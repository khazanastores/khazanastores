/**
 * Contacts Routes: /api/contacts
 *
 * GET  /api/contacts            -> List contacts (paginated, searchable, filterable)
 * POST /api/contacts            -> Create / toggle status / delete / import contacts
 */

import { jsonResponse, errorResponse, generateId, nowISO } from '../utils/helpers.js';

// ══════════════════════════════════════════════════════════════
// LIST CONTACTS
// ══════════════════════════════════════════════════════════════
async function listContacts(request, env) {
  const url = new URL(request.url);
  const page   = Math.max(1, parseInt(url.searchParams.get('page')  || '1', 10));
  const limit  = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10)));
  const search = (url.searchParams.get('search') || '').trim();
  const source = (url.searchParams.get('source') || 'all').trim();
  const status = (url.searchParams.get('status') || 'all').trim();
  const offset = (page - 1) * limit;

  // Build WHERE clause
  const conditions = [];
  const params     = [];

  if (search) {
    conditions.push('(c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  if (source && source !== 'all') {
    conditions.push('c.source = ?');
    params.push(source);
  }
  if (status && status !== 'all') {
    conditions.push('c.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

  // Count total
  const countQuery = `SELECT COUNT(*) AS total FROM contacts c ${where}`;
  const countResult = await env.DB.prepare(countQuery).bind(...params).first();
  const total = countResult?.total || 0;

  // Fetch page
  const selectQuery = `
    SELECT c.id, c.name, c.email, c.phone, c.source, c.status, c.created_at
    FROM contacts c 
    ${where}
    ORDER BY c.created_at DESC
    LIMIT ? OFFSET ?
  `;
  const contacts = await env.DB.prepare(selectQuery).bind(...params, limit, offset).all();

  return jsonResponse({
    success: true,
    contacts: contacts.results || [],
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  }, 200, env);
}

// ══════════════════════════════════════════════════════════════
// ADD CONTACT
// ══════════════════════════════════════════════════════════════
async function addContact(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { name, email, phone, source } = body;
  if (!name || !email) return errorResponse('Name and email are required.', 400, env);

  // Check duplicate email
  const existing = await env.DB.prepare(
    'SELECT id FROM contacts WHERE email = ?'
  ).bind(email.toLowerCase().trim()).first();
  if (existing) return errorResponse('A contact with this email already exists.', 409, env);

  const id  = generateId();
  const now = nowISO();
  await env.DB.prepare(`
    INSERT INTO contacts (id, name, email, phone, source, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'Subscribed', ?)
  `).bind(id, name.trim(), email.toLowerCase().trim(), phone || null, source || 'Manual Import', now).run();

  // Send welcome email via Resend if configured
  let email_sent = false;
  try {
    if (env.RESEND_API_KEY) {
      const rawConfig = await env.APP_CONFIG?.get('app_config');
      const config = rawConfig ? JSON.parse(rawConfig) : {};
      const fromEmail = config.fromEmail || env.ADMIN_EMAIL || 'no-reply@yourdomain.com';
      const fromName  = config.fromName  || env.APP_NAME || 'Connect Portal';

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [email.toLowerCase().trim()],
          subject: `Welcome, ${name}! You're subscribed.`,
          html: `<p>Hi ${name},</p><p>Thank you for subscribing. We will keep you updated with our latest news and offers.</p><p>Best regards,<br>${fromName}</p>`
        })
      });
      email_sent = true;
    }
  } catch (_) { /* silent — welcome email is optional */ }

  return jsonResponse({ success: true, id, email_sent }, 201, env);
}

// ══════════════════════════════════════════════════════════════
// TOGGLE STATUS
// ══════════════════════════════════════════════════════════════
async function toggleStatus(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { id, status } = body;
  if (!id || !status) return errorResponse('Contact id and status are required.', 400, env);
  if (!['Subscribed', 'Unsubscribed'].includes(status))
    return errorResponse('Status must be Subscribed or Unsubscribed.', 400, env);

  await env.DB.prepare('UPDATE contacts SET status = ? WHERE id = ?').bind(status, id).run();
  return jsonResponse({ success: true, status }, 200, env);
}

// ══════════════════════════════════════════════════════════════
// DELETE CONTACT
// ══════════════════════════════════════════════════════════════
async function deleteContact(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { id } = body;
  if (!id) return errorResponse('Contact id is required.', 400, env);

  await env.DB.prepare('DELETE FROM contacts WHERE id = ?').bind(id).run();
  return jsonResponse({ success: true, message: 'Contact deleted successfully.' }, 200, env);
}

// ══════════════════════════════════════════════════════════════
// BULK CSV IMPORT
// ══════════════════════════════════════════════════════════════
async function importContacts(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return errorResponse('Invalid JSON body.', 400, env); }

  const { contacts } = body;
  if (!Array.isArray(contacts) || contacts.length === 0)
    return errorResponse('No contacts provided.', 400, env);

  const now = nowISO();
  let count = 0;
  let skipped = 0;

  for (const c of contacts.slice(0, 500)) {
    if (!c.email || !c.name) { skipped++; continue; }
    try {
      const id = generateId();
      await env.DB.prepare(`
        INSERT OR IGNORE INTO contacts (id, name, email, phone, source, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'Subscribed', ?)
      `).bind(id, c.name.trim(), c.email.toLowerCase().trim(), c.phone || null, c.source || 'Manual Import', now).run();
      count++;
    } catch (_) { skipped++; }
  }

  return jsonResponse({ success: true, count, skipped }, 200, env);
}

// ══════════════════════════════════════════════════════════════
// ROUTE HANDLER
// ══════════════════════════════════════════════════════════════
export async function handleContacts(request, env, pathname) {
  const method = request.method;

  if (pathname === '/api/contacts' && method === 'GET') return listContacts(request, env);

  if (pathname === '/api/contacts' && method === 'POST') {
    let body;
    try { body = await request.clone().json(); }
    catch { return errorResponse('Invalid JSON body.', 400, env); }

    const { action } = body;
    if (action === 'add')           return addContact(request, env);
    if (action === 'toggle_status') return toggleStatus(request, env);
    if (action === 'delete')        return deleteContact(request, env);
    if (action === 'import')        return importContacts(request, env);

    return errorResponse('Unknown action.', 400, env);
  }

  return errorResponse('Contacts route not found.', 404, env);
}
