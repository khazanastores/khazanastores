/**
 * Connect CRM — Central API Client Module
 * Connects frontend to Cloudflare Worker API (http://127.0.0.1:8787 dev / production Worker URL)
 *
 * Usage:
 *   API.inquiries.list()
 *   API.contacts.list({ page: 1, limit: 50 })
 *   API.campaigns.email.send({ name, subject, audience, bodyHtml })
 */

(function (global) {
  'use strict';

  // ── API Base URL ────────────────────────────────────────────
  const isLocalhost = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '[::1]'
  );

  const API_BASE = (function() {
    let base = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL)
      ? CONFIG.API_BASE_URL
      : (isLocalhost ? 'http://127.0.0.1:8787' : window.location.origin);
    if (!base.endsWith('/api')) {
      base = base.replace(/\/$/, '') + '/api';
    }
    return base;
  })();

  // ── Session Management ──────────────────────────────────────
  const SESSION_KEY = 'connect_session_token';
  const USER_KEY    = 'connect_user';
  const LEGACY_KEY  = '7dc_session_token';

  function getToken() {
    const token = sessionStorage.getItem(SESSION_KEY) || 
                  localStorage.getItem(SESSION_KEY) ||
                  sessionStorage.getItem(LEGACY_KEY) ||
                  localStorage.getItem(LEGACY_KEY);
    if (!token || token === 'undefined' || token === 'null' || token.trim() === '') {
      return null;
    }
    return token;
  }

  function setToken(token, user, remember = false) {
    if (!token || token === 'undefined' || token === 'null' || typeof token !== 'string') {
      console.warn('[Session] Invalid token provided to setToken, ignoring');
      return;
    }
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(SESSION_KEY, token);
    if (user) {
      storage.setItem(USER_KEY, JSON.stringify(user));
    }
  }

  function clearToken() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(LEGACY_KEY);
    localStorage.removeItem(LEGACY_KEY);
  }

  function getUser() {
    const raw = sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY);
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  function isLoggedIn() {
    return !!getToken();
  }

  // ── Core Fetch Wrapper ──────────────────────────────────────
  async function apiFetch(method, endpoint, body = null, options = {}) {
    const url = API_BASE + endpoint;
    const token = getToken();

    const headers = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['X-Session-Token'] = token;
    }

    const config = {
      method,
      headers,
    };

    if (body && method !== 'GET') {
      config.body = JSON.stringify(body);
    }

    try {
      const res = await fetch(url, config);
      const data = await res.json();

      // Handle unauthorized (session expired)
      if (res.status === 401 && !options.skipAuthRedirect) {
        clearToken();
        // Only redirect if not already on login page
        if (!window.location.pathname.endsWith('index.html') && !window.location.pathname.endsWith('/')) {
          window.location.href = 'index.html';
        }
        return null;
      }

      return { ok: res.ok, status: res.status, data };

    } catch (err) {
      console.warn(`[API Error] ${method} ${endpoint}:`, err.message);
      return {
        ok: false,
        status: 0,
        data: { success: false, error: 'Network error. Make sure the API server / Cloudflare Worker is running.' }
      };
    }
  }

  // ── API Namespace ───────────────────────────────────────────
  const api = {
    get:    (endpoint, options = {}) => apiFetch('GET', endpoint, null, options),
    post:   (endpoint, body, options = {}) => apiFetch('POST', endpoint, body, options),
    put:    (endpoint, body, options = {}) => apiFetch('PUT', endpoint, body, options),
    patch:  (endpoint, body, options = {}) => apiFetch('PATCH', endpoint, body, options),
    delete: (endpoint, options = {}) => apiFetch('DELETE', endpoint, null, options),

    // ── Health / Diagnostics ──────────────────────────────────
    health: () => apiFetch('GET', '/health', null, { skipAuthRedirect: true }),

    // ── Auth helpers ──────────────────────────────────────────
    auth: {
      sendOTP: (email, turnstileToken = null) => {
        const body = { email };
        if (turnstileToken) body.turnstileToken = turnstileToken;
        return apiFetch('POST', '/auth/send-otp', body, { skipAuthRedirect: true });
      },
      verifyOTP: (email, otp) => apiFetch('POST', '/auth/verify-otp', { email, otp }, { skipAuthRedirect: true }),
      me: () => apiFetch('GET', '/auth/me', null, { skipAuthRedirect: true }),
      logout: async () => {
        try { await apiFetch('POST', '/auth/logout'); } catch (_) {}
        clearToken();
        window.location.href = 'index.html';
      },
      branding: () => apiFetch('GET', '/auth/branding', null, { skipAuthRedirect: true }),
      twoFA: {
        generate: () => apiFetch('POST', '/auth/2fa/generate'),
        verifySetup: (secret, code) => apiFetch('POST', '/auth/2fa/verify-setup', { secret, code }),
        disable: () => apiFetch('POST', '/auth/2fa/disable'),
        status: () => apiFetch('GET', '/auth/2fa/status'),
        verify: (tempToken, code) => apiFetch('POST', '/auth/2fa/verify', { tempToken, code }, { skipAuthRedirect: true })
      }
    },

    // ── Session ───────────────────────────────────────────────
    session: { getToken, setToken, clearToken, getUser, isLoggedIn },

    // ── Dashboard ─────────────────────────────────────────────
    dashboard: {
      stats: () => apiFetch('GET', '/dashboard/stats')
    },

    // ── Inquiries ─────────────────────────────────────────────
    inquiries: {
      list: (params = {}) => {
        const qs = new URLSearchParams(params).toString();
        return apiFetch('GET', `/inquiries${qs ? '?' + qs : ''}`);
      },
      get:    (id)   => apiFetch('GET', `/inquiries/${id}`),
      create: (data) => apiFetch('POST', '/inquiries', data, { skipAuthRedirect: true }),
      delete: (id)   => apiFetch('DELETE', `/inquiries/${id}`)
    },

    // ── Contacts ──────────────────────────────────────────────
    contacts: {
      list: (params = {}) => {
        const qs = new URLSearchParams(params).toString();
        return apiFetch('GET', `/contacts${qs ? '?' + qs : ''}`);
      },
      add: (data) => apiFetch('POST', '/contacts', { action: 'add', ...data }),
      toggleStatus: (id, status) => apiFetch('POST', '/contacts', { action: 'toggle_status', id, status }),
      delete: (id) => apiFetch('POST', '/contacts', { action: 'delete', id }),
      import: (contacts) => apiFetch('POST', '/contacts', { action: 'import', contacts })
    },

    // ── Campaigns ─────────────────────────────────────────────
    campaigns: {
      email: {
        list: () => apiFetch('GET', '/campaigns/email'),
        send: (data) => apiFetch('POST', '/campaigns/email/send', data),
        test: (data) => apiFetch('POST', '/campaigns/email/test', data)
      },
      whatsapp: {
        list: () => apiFetch('GET', '/campaigns/whatsapp'),
        send: (data) => apiFetch('POST', '/campaigns/whatsapp/send', data)
      },
      jobs: {
        list: () => apiFetch('GET', '/campaigns/jobs'),
        run: (jobId) => apiFetch('POST', '/campaigns/jobs/run', { job_id: jobId }),
        cancel: (jobId) => apiFetch('POST', '/campaigns/jobs/cancel', { job_id: jobId })
      }
    },

    // ── Notifications ─────────────────────────────────────────
    notifications: {
      list: (params = {}) => {
        const qs = new URLSearchParams(params).toString();
        return apiFetch('GET', `/notifications${qs ? '?' + qs : ''}`);
      },
      markRead: (id) => apiFetch('PATCH', `/notifications/${id}/read`),
      markAllRead: () => apiFetch('POST', '/notifications/read-all')
    },

    // ── Config ────────────────────────────────────────────────
    config: {
      get: () => apiFetch('GET', '/config'),
      save: (data) => apiFetch('PUT', '/config', data)
    }
  };

  // ── Auth Guard (call on protected pages) ────────────────────
  api.requireAuth = async function () {
    const token = getToken();
    if (!token) {
      window.location.href = 'index.html';
      return false;
    }

    const res = await api.auth.me();
    // Only redirect if explicitly rejected with 401 Unauthorized by the server
    if (res && res.status === 401) {
      clearToken();
      window.location.href = 'index.html';
      return false;
    }

    return true;
  };

  // ── Auto-initialize branding elements on load ──────────────
  async function initBranding() {
    try {
      const res = await api.auth.branding();
      if (res && res.ok && res.data?.data) {
        const brand = res.data.data;
        
        // Apply brand logo to header / login
        if (brand.logoBase64) {
          const logoEls = document.querySelectorAll('img[src*="logo.png"]');
          logoEls.forEach(img => {
            img.src = brand.logoBase64;
          });
        }

        // Apply brand favicon
        if (brand.faviconBase64) {
          let faviconLink = document.querySelector('link[rel*="icon"]');
          if (!faviconLink) {
            faviconLink = document.createElement('link');
            faviconLink.rel = 'icon';
            document.head.appendChild(faviconLink);
          }
          faviconLink.href = brand.faviconBase64;
        }

        // Update brand title if present
        if (brand.brandName && brand.brandName !== 'Connect') {
          const title = document.querySelector('title');
          if (title) {
            title.textContent = title.textContent.replace('7 Days Creation', brand.brandName).replace('Connect', brand.brandName);
          }
        }
      }

      // Auto-sync logged-in user details to topbar dropdown across all pages
      const currentUser = api.session.getUser();
      if (currentUser) {
        const dropdownName = document.querySelector('.dropdown-user-details strong');
        const dropdownEmail = document.querySelector('.dropdown-user-details span');
        if (dropdownName && currentUser.name) dropdownName.textContent = currentUser.name;
        if (dropdownEmail && currentUser.email) dropdownEmail.textContent = currentUser.email;
      }
    } catch (e) {
      console.warn('[Branding] Failed to apply branding config:', e);
    }
  }

  // Run on DOM Content Loaded
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBranding);
    } else {
      initBranding();
    }
  }

  // ── Expose globally ─────────────────────────────────────────
  global.API = api;
  global.API_BASE = API_BASE;

})(window);
