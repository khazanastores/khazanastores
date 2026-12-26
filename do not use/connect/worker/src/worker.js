/**
 * Connect CRM & Communication Portal API Worker
 * Cloudflare Worker entry point
 * Routes:
 *   /api/health
 *   /api/auth/*
 *   /api/inquiries/*
 *   /api/campaigns/*
 *   /api/notifications/*
 *   /api/config/*
 *   /api/dashboard/*
 *   /api/contacts
 */

import { handleAuth } from './routes/auth.js';
import { handleInquiries } from './routes/inquiries.js';
import { handleCampaigns } from './routes/campaigns.js';
import { handleNotifications } from './routes/notifications.js';
import { handleConfig } from './routes/config.js';
import { handleDashboard } from './routes/dashboard.js';
import { handleContacts } from './routes/contacts.js';
import { authenticate } from './middleware/auth.js';
import { corsHeaders, jsonResponse, errorResponse } from './utils/helpers.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // ── Handle CORS Origin Determination ───────────────────────
    const requestOrigin = request.headers.get('Origin') || '*';
    let corsOrigin = '*';

    if (requestOrigin !== '*') {
      if (env && env.CORS_ORIGIN) {
        if (env.CORS_ORIGIN === '*') {
          corsOrigin = '*';
        } else {
          const allowedList = env.CORS_ORIGIN.split(',').map(s => s.trim().toLowerCase());
          if (allowedList.includes(requestOrigin.toLowerCase()) || allowedList.includes('*')) {
            corsOrigin = requestOrigin;
          }
        }
      }
      
      // Auto-allow local development on any port
      if (corsOrigin === '*' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)) {
        corsOrigin = requestOrigin;
      }
    }

    // ── Preflight OPTIONS Request ──────────────────────────────
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': corsOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Session-Token',
          'Access-Control-Max-Age': '86400',
        }
      });
    }

    // Helper to inject headers
    const applyCors = (res) => {
      const newHeaders = new Headers(res.headers);
      newHeaders.set('Access-Control-Allow-Origin', corsOrigin);
      newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      newHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Session-Token');
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers: newHeaders
      });
    };

    // ── Route dispatcher ─────────────────────────────────────────
    try {
      let response;

      // 1. Health check & Diagnostics (public)
      if (pathname === '/api/health' || pathname === '/health') {
        let dbOk = false;
        try {
          const res = await env.DB.prepare('SELECT 1 as alive').first();
          dbOk = res?.alive === 1;
        } catch (_) {}

        return applyCors(jsonResponse({
          status: 'ok',
          app: env.APP_NAME || 'Connect Portal',
          version: '1.2.0',
          databaseConnected: dbOk,
          timestamp: new Date().toISOString()
        }, 200, env, corsOrigin));
      }

      // 2. Public auth routes
      if (pathname.startsWith('/api/auth')) {
        response = await handleAuth(request, env, pathname);
      } 
      // 3. Public inquiry creation (from website forms / inquiry page)
      else if (pathname === '/api/inquiries' && request.method === 'POST') {
        // Optional session check: if token provided, attach session
        request.session = await authenticate(request, env);
        response = await handleInquiries(request, env, pathname);
      } 
      // 4. All other /api/* routes require a valid session
      else {
        const session = await authenticate(request, env);
        if (!session) {
          response = errorResponse('Unauthorized. Please log in.', 401, env, corsOrigin);
        } else {
          // Attach session to request for downstream handlers
          request.session = session;

          if (pathname.startsWith('/api/inquiries')) {
            response = await handleInquiries(request, env, pathname);
          } else if (pathname.startsWith('/api/campaigns')) {
            response = await handleCampaigns(request, env, pathname);
          } else if (pathname.startsWith('/api/notifications')) {
            response = await handleNotifications(request, env, pathname);
          } else if (pathname.startsWith('/api/contacts')) {
            response = await handleContacts(request, env, pathname);
          } else if (pathname.startsWith('/api/config')) {
            response = await handleConfig(request, env, pathname);
          } else if (pathname.startsWith('/api/dashboard')) {
            response = await handleDashboard(request, env, pathname);
          } else {
            response = errorResponse('Endpoint not found', 404, env, corsOrigin);
          }
        }
      }

      return applyCors(response);

    } catch (err) {
      console.error('[Worker Fatal Error]', err);
      return applyCors(errorResponse('Internal Server Error: ' + err.message, 500, env, corsOrigin));
    }
  },

  async scheduled(event, env, ctx) {
    console.log('[Cron Trigger] Scheduled campaign check at', new Date().toISOString());
  }
};
