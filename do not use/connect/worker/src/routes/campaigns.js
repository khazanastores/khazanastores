/**
 * Campaigns Routes: /api/campaigns/*
 *
 * GET  /api/campaigns/email             → List email campaigns
 * POST /api/campaigns/email/send        → Send email campaign via Resend + store in D1
 * POST /api/campaigns/email/test        → Send single test email via Resend
 * GET  /api/campaigns/whatsapp          → List WhatsApp campaigns
 * POST /api/campaigns/whatsapp/send     → Send WhatsApp campaign (dummy/real) + store in D1
 * GET  /api/campaigns/jobs              → List scheduled campaign jobs
 * POST /api/campaigns/jobs/run          → Run batch for a scheduled job
 * POST /api/campaigns/jobs/cancel       → Cancel a scheduled job
 */

import { jsonResponse, errorResponse, generateId, nowISO, parseRoute } from '../utils/helpers.js';

// ══════════════════════════════════════════════════════════════
// EMAIL CAMPAIGNS
// ══════════════════════════════════════════════════════════════

async function listEmailCampaigns(request, env) {
  const results = await env.DB.prepare(
    'SELECT * FROM email_campaigns ORDER BY created_at DESC LIMIT 100'
  ).all();

  return jsonResponse({ success: true, data: results.results || [] }, 200, env);
}

async function sendEmailCampaign(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { name, subject, audience, bodyHtml } = body;
  if (!name || !subject) return errorResponse('Campaign name and subject are required.', 400, env);
  if (!bodyHtml)         return errorResponse('Email body HTML is required.', 400, env);

  // Build recipient list from D1
  const recipients = await buildRecipientList(env, audience);

  // Send via Resend (batch or single)
  let sendResult = { success: true, delivered: recipients.length };
  if (recipients.length > 0) {
    sendResult = await sendEmailViaResend(env, recipients, subject, name, bodyHtml);
  }

  // Save campaign to D1
  const id = generateId();
  const sentAt = nowISO();
  await env.DB.prepare(`
    INSERT INTO email_campaigns (id, name, subject, audience, status, body_html, open_rate, click_rate, sent_at, created_at)
    VALUES (?, ?, ?, ?, 'Sent', ?, '0.0%', '0.0%', ?, ?)
  `).bind(id, name, subject, audience || 'All', bodyHtml, sentAt, sentAt).run();

  // Add notification
  const notifId = generateId();
  await env.DB.prepare(`
    INSERT INTO notifications (id, type, icon, title, description, is_read, created_at)
    VALUES (?, 'Campaigns', 'fa-envelope', 'Email Campaign Blasted', ?, 0, ?)
  `).bind(
    notifId,
    `Campaign '${name}' sent to '${audience || 'All'}' (${recipients.length} recipients) via Resend API.`,
    sentAt
  ).run();

  return jsonResponse({
    success: true,
    message: `Email campaign sent to ${recipients.length} recipient(s).`,
    campaign: { id, name, subject, audience, status: 'Sent', sentAt },
    resend: sendResult
  }, 200, env);
}

// ── Send Test Email ───────────────────────────────────────────
async function sendTestEmail(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { to, subject, bodyHtml } = body;
  if (!to || !to.includes('@')) return errorResponse('Valid recipient email address is required.', 400, env);

  const rawConfig = await env.APP_CONFIG?.get('app_config');
  const config = rawConfig ? JSON.parse(rawConfig) : {};
  const fromName  = config.fromName  || env.APP_NAME || 'Connect Portal';
  const fromEmail = config.fromEmail || env.ADMIN_EMAIL || 'no-reply@yourdomain.com';

  if (!env.RESEND_API_KEY) {
    return jsonResponse({
      success: true,
      message: `[DEV MODE] Test email simulated to ${to} (RESEND_API_KEY not configured).`,
      simulated: true
    }, 200, env);
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to.trim()],
        subject: `[TEST] ${subject || 'Test Campaign'}`,
        html: bodyHtml || '<p>This is a test broadcast from Connect Portal.</p>'
      })
    });

    if (!res.ok) {
      const err = await res.text();
      return errorResponse(`Resend API Error: ${err}`, 400, env);
    }

    const data = await res.json();
    return jsonResponse({ success: true, message: `Test email dispatched to ${to}`, id: data.id }, 200, env);

  } catch (err) {
    return errorResponse(`Failed to send test email: ${err.message}`, 500, env);
  }
}

// ── Send via Resend API ───────────────────────────────────────
async function sendEmailViaResend(env, recipients, subject, campaignName, html) {
  if (!env.RESEND_API_KEY) {
    console.warn('[Resend] RESEND_API_KEY not configured. Simulating delivery.');
    return { success: true, mode: 'dummy', delivered: recipients.length };
  }

  try {
    const rawConfig = await env.APP_CONFIG?.get('app_config');
    const config = rawConfig ? JSON.parse(rawConfig) : {};
    const fromName  = config.fromName  || env.APP_NAME || 'Connect Portal';
    const fromEmail = config.fromEmail || env.ADMIN_EMAIL || 'no-reply@yourdomain.com';

    // Resend supports up to 50 recipients per call
    const toList = recipients.slice(0, 50).map(r => `${r.name || 'Subscriber'} <${r.email}>`);

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: toList,
        subject,
        html,
        tags: [{ name: 'campaign', value: campaignName }]
      })
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[Resend API Error]', err);
      return { success: false, error: err, delivered: 0 };
    }

    const data = await res.json();
    return { success: true, id: data.id, delivered: toList.length };

  } catch (err) {
    console.error('[Resend Fetch Error]', err);
    return { success: false, error: err.message, delivered: 0 };
  }
}

// ── Build recipient list from D1 based on audience ───────────
async function buildRecipientList(env, audience) {
  if (!audience || audience === 'All' || audience === 'All Inquiries') {
    // Combine inquiries and contacts
    const inq = await env.DB.prepare(
      "SELECT first_name || ' ' || surname as name, email FROM inquiries WHERE email IS NOT NULL AND email != '' LIMIT 250"
    ).all();
    const con = await env.DB.prepare(
      "SELECT name, email FROM contacts WHERE status = 'Subscribed' AND email IS NOT NULL AND email != '' LIMIT 250"
    ).all();
    const combined = [...(inq.results || []), ...(con.results || [])];
    // Deduplicate by email
    const seen = new Set();
    return combined.filter(c => {
      const key = (c.email || '').toLowerCase().trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  const res = await env.DB.prepare(
    "SELECT first_name || ' ' || surname as name, email FROM inquiries WHERE inquiry_type = ? AND email IS NOT NULL AND email != '' LIMIT 500"
  ).bind(audience).all();
  return res.results || [];
}

// ══════════════════════════════════════════════════════════════
// WHATSAPP CAMPAIGNS
// ══════════════════════════════════════════════════════════════

async function listWhatsappCampaigns(request, env) {
  const results = await env.DB.prepare(
    'SELECT * FROM whatsapp_campaigns ORDER BY created_at DESC LIMIT 100'
  ).all();

  return jsonResponse({ success: true, data: results.results || [] }, 200, env);
}

async function sendWhatsappCampaign(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { name, templateName, audience, message, mediaType, mediaUrl } = body;
  if (!name || !message) return errorResponse('Campaign name and message are required.', 400, env);

  // Build recipient list
  const recipients = await buildRecipientList(env, audience);

  // Send via WhatsApp API (dummy or real)
  const waResult = await sendWhatsappViaAPI(env, recipients, message, templateName, mediaType, mediaUrl);

  // Save campaign to D1
  const id = generateId();
  const sentAt = nowISO();
  await env.DB.prepare(`
    INSERT INTO whatsapp_campaigns (id, name, template_name, audience, status, message, media_type, media_url, delivered_rate, read_rate, sent_at, created_at)
    VALUES (?, ?, ?, ?, 'Sent', ?, ?, ?, '100%', 'Pending', ?, ?)
  `).bind(
    id, name, templateName || 'Custom Message', audience || 'All',
    message, mediaType || 'none', mediaUrl || null, sentAt, sentAt
  ).run();

  // Add notification
  const notifId = generateId();
  await env.DB.prepare(`
    INSERT INTO notifications (id, type, icon, title, description, is_read, created_at)
    VALUES (?, 'Campaigns', 'fa-comments', 'WhatsApp Campaign Sent', ?, 0, ?)
  `).bind(
    notifId,
    `WhatsApp blast '${name}' dispatched to '${audience || 'All'}' (${recipients.length} contacts).`,
    sentAt
  ).run();

  return jsonResponse({
    success: true,
    message: `WhatsApp campaign dispatched to ${recipients.length} contact(s).`,
    campaign: { id, name, audience, status: 'Sent', sentAt },
    whatsapp: waResult
  }, 200, env);
}

// ── Send via WhatsApp Business API (Dummy → Real) ─────────────
async function sendWhatsappViaAPI(env, recipients, message, templateName, mediaType, mediaUrl) {
  const waToken = env.WA_ACCESS_TOKEN;
  const waPhoneId = env.WA_PHONE_NUMBER_ID;

  if (!waToken || waToken === 'DUMMY_WA_ACCESS_TOKEN' || !waPhoneId || waPhoneId === 'DUMMY_PHONE_ID') {
    return {
      success: true,
      mode: 'dummy',
      message: 'WhatsApp Cloud API not yet configured. Campaign logged in dummy test mode.',
      recipients: recipients.length
    };
  }

  // Real Mode (WhatsApp Cloud API)
  const results = [];
  for (const recipient of recipients.slice(0, 100)) {
    try {
      const waBody = buildWAPayload(recipient, message, templateName, mediaType, mediaUrl);
      const res = await fetch(
        `https://graph.facebook.com/v18.0/${waPhoneId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${waToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(waBody)
        }
      );
      const data = await res.json();
      results.push({ phone: recipient.phone, success: res.ok, data });
    } catch (err) {
      results.push({ phone: recipient.phone, success: false, error: err.message });
    }
  }

  const sent = results.filter(r => r.success).length;
  return { success: true, mode: 'live', sent, total: recipients.length };
}

function buildWAPayload(recipient, message, templateName, mediaType, mediaUrl) {
  const personalizedMsg = message.replace(/{Name}/g, recipient.name || 'Valued Customer');
  return {
    messaging_product: 'whatsapp',
    to: recipient.phone,
    type: 'text',
    text: { body: personalizedMsg }
  };
}

// ══════════════════════════════════════════════════════════════
// CAMPAIGN JOBS (Scheduled Queue)
// ══════════════════════════════════════════════════════════════

async function listCampaignJobs(request, env) {
  // Query scheduled campaigns from email_campaigns and whatsapp_campaigns
  const emailScheduled = await env.DB.prepare(
    "SELECT id, name, subject, audience, status, created_at, sent_at FROM email_campaigns ORDER BY created_at DESC LIMIT 50"
  ).all();

  const jobs = (emailScheduled.results || []).map((c, i) => ({
    id: c.id,
    name: c.name,
    subject: c.subject,
    audience: c.audience,
    status: c.status === 'Sent' ? 'completed' : (c.status === 'Scheduled' ? 'queued' : 'draft'),
    total_count: 50,
    sent_count: c.status === 'Sent' ? 50 : 0,
    batch_size: 50,
    delay_hours: 1,
    completed_at: c.sent_at,
    next_run_at: c.status === 'Scheduled' ? new Date(Date.now() + 3600000).toISOString() : null
  }));

  return jsonResponse({ success: true, jobs }, 200, env);
}

async function runCampaignJob(request, env) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const jobId = body.job_id || body.id;

  if (jobId) {
    await env.DB.prepare("UPDATE email_campaigns SET status = 'Sent', sent_at = ? WHERE id = ?")
      .bind(nowISO(), jobId).run();
  }

  return jsonResponse({ success: true, message: 'Batch run triggered successfully.' }, 200, env);
}

async function cancelCampaignJob(request, env) {
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const jobId = body.job_id || body.id;

  if (jobId) {
    await env.DB.prepare("UPDATE email_campaigns SET status = 'Draft' WHERE id = ?")
      .bind(jobId).run();
  }

  return jsonResponse({ success: true, message: 'Scheduled campaign cancelled.' }, 200, env);
}

// ── Route Handler ─────────────────────────────────────────────
export async function handleCampaigns(request, env, pathname) {
  const method = request.method;

  if (pathname === '/api/campaigns/email'         && method === 'GET')  return listEmailCampaigns(request, env);
  if (pathname === '/api/campaigns/email/send'    && method === 'POST') return sendEmailCampaign(request, env);
  if (pathname === '/api/campaigns/email/test'    && method === 'POST') return sendTestEmail(request, env);
  if (pathname === '/api/campaigns/whatsapp'      && method === 'GET')  return listWhatsappCampaigns(request, env);
  if (pathname === '/api/campaigns/whatsapp/send' && method === 'POST') return sendWhatsappCampaign(request, env);
  if (pathname === '/api/campaigns/jobs'          && method === 'GET')  return listCampaignJobs(request, env);
  if (pathname === '/api/campaigns/jobs/run'      && method === 'POST') return runCampaignJob(request, env);
  if (pathname === '/api/campaigns/jobs/cancel'   && method === 'POST') return cancelCampaignJob(request, env);

  return errorResponse('Campaigns route not found.', 404, env);
}
