# Connect Module — Instant Installation & Integration Guide
### Standalone Reusable CRM, Lead Capture & Multi-Channel Marketing Section

Ye **Connect Module** ek completely modular, plug-and-play solution he. Aap is pure `connect/` folder ko **kisi bhi project ya domain** me direct copy-paste karke use kar sakte ho.

Is module me 2 parts shamil he:
1. **Frontend (Static HTML/JS/CSS)**: Premium dashboard, Lead/Inquiry manager, Marketing Contacts with 3-step CSV wizard, Email/WhatsApp Campaign Studio with real-time builders, 2FA Security, and Notifications.
2. **Backend (Cloudflare Worker API)**: Serverless, zero-maintenance backend running on Cloudflare Workers, Cloudflare D1 (SQL Database), Cloudflare KV (Fast Cache & Session Store), and Resend API.

---

## 🚀 5-Minute Quick Setup Guide

### Step 1: Copy Folder into Your Project
Apne project directory me `connect/` folder ko paste karo:
```text
your-project/
  └── connect/           <-- (Ye pura module yaha paste kare)
       ├── index.html    (Admin Login with OTP & 2FA)
       ├── dashboard.html
       ├── contacts.html
       ├── email-campaign.html
       ├── whatsapp-campaign.html
       ├── email-template.html
       ├── whatsapp-template.html
       ├── inquiry.html  (Public lead submission form)
       ├── settings.html
       ├── users.html
       ├── notifications.html
       ├── profile.html
       ├── js/config.js  <-- (Yaha backend Worker URL update kare)
       └── worker/       <-- (Cloudflare Worker backend)
```

---

### Step 2: Cloudflare Resources Create Kare (One-time)
Terminal open karke `worker/` folder me jao:
```bash
cd connect/worker
npm install
```

Wrangler login check kare:
```bash
npx wrangler login
```

Ab required Cloudflare resources banaye:
```bash
# 1. D1 Database banaye
npx wrangler d1 create connect-db

# 2. KV Cache & Session Namespace banaye
npx wrangler kv namespace create connect-cache

# 3. R2 Asset Storage Bucket banaye (Optional for image uploads)
npx wrangler r2 bucket create connect-assets
```
> **Tip:** In commands se jo **Database ID** aur **KV Namespace ID** generate ho, unhe note kar le.

---

### Step 3: `wrangler.toml` Me IDs Update Kare
[connect/worker/wrangler.toml](file:///c:/xampp/htdocs/connect/worker/wrangler.toml) open kare aur IDs paste kare:

```toml
[[d1_databases]]
binding = "DB"
database_name = "connect-db"
database_id = "PASTE_YOUR_D1_DATABASE_ID_HERE"
migrations_dir = "migrations"

[[kv_namespaces]]
binding = "CACHE"
id = "PASTE_YOUR_KV_NAMESPACE_ID_HERE"

[[kv_namespaces]]
binding = "SESSIONS"
id = "PASTE_YOUR_KV_NAMESPACE_ID_HERE"

[[kv_namespaces]]
binding = "OTP_STORE"
id = "PASTE_YOUR_KV_NAMESPACE_ID_HERE"

[[kv_namespaces]]
binding = "APP_CONFIG"
id = "PASTE_YOUR_KV_NAMESPACE_ID_HERE"

[vars]
ADMIN_EMAIL = "admin@yourdomain.com"     # Whitelisted admin email for login
CORS_ORIGIN = "*"                        # Or "https://yourwebsite.com"
APP_NAME = "Your Brand Name"             # Display name
TURNSTILE_ENABLED = false                # Set true if using Captcha
```

---

### Step 4: Database Tables Initialize Kare
D1 database me tables create karne ke liye ye command chalaye:

```bash
# Remote Cloudflare database pe schema apply kare:
npm run db:seed:remote
```
*(Local development ke liye `npm run db:seed:local` chala sakte he).*

Agar aapko shuruat me hi apna admin email whitelist karna ho to [schema/schema.sql](file:///c:/xampp/htdocs/connect/schema/schema.sql) me line 34 pe apna email likh kar run kar sakte he:
```sql
INSERT INTO admin_users (email, name, role) VALUES ('admin@yourdomain.com', 'Admin User', 'superadmin');
```

---

### Step 5: Worker Secrets Set Kare
Terminal me ye secrets set kare:

```bash
# 1. Random Session Signature Secret
openssl rand -base64 32 | npx wrangler secret put SESSION_SECRET

# 2. Resend API Key (Email sending ke liye https://resend.com se free key le)
npx wrangler secret put RESEND_API_KEY

# 3. Cloudflare Turnstile Secret Key (Optional - bot protection ke liye)
npx wrangler secret put TURNSTILE_SECRET_KEY
```

---

### Step 6: Worker Deploy Kare
```bash
npx wrangler deploy
```
Deploy hote hi Cloudflare aapko API URL dega:
`https://connect-api.YOUR-SUBDOMAIN.workers.dev`

---

### Step 7: Frontend `js/config.js` Update Kare
[connect/js/config.js](file:///c:/xampp/htdocs/connect/js/config.js) open kare aur apna Worker URL set kare:

```javascript
const CONFIG = {
  APP_NAME: "Your Brand Name",
  API_BASE_URL: "https://connect-api.YOUR-SUBDOMAIN.workers.dev",
  TURNSTILE_SITE_KEY: "", // Cloudflare Turnstile public key (optional)
  VERSION: "1.2.0",
};
```

**Ho Gaya! 🎉**
Ab aap `index.html` open karke apne whitelisted email se login kar sakte he.

---

## 🛠️ Local Development (Offline Testing)

Agar aapko bina Cloudflare pe deploy kiye apne computer pe test karna he:

1. Terminal me Worker start kare:
   ```bash
   cd connect/worker
   npm run dev
   ```
   *Worker local server http://127.0.0.1:8787 pe chalne lagega.*

2. [js/config.js](file:///c:/xampp/htdocs/connect/js/config.js) me URL set kare:
   ```javascript
   API_BASE_URL: "http://127.0.0.1:8787"
   ```

3. Browser me `http://localhost/connect/index.html` ya VS Code Live Server se open kare.

4. **Dev OTP Feature**: Local testing me OTP console aur API response me auto-display ho jata he, isliye email deliver hone ka wait karne ki zaroorat nahi padti!

---

## 🔍 Health & Diagnostic Check
Aap kisi bhi waqt apne deployed Worker ki health check kar sakte he:
`GET https://connect-api.YOUR-SUBDOMAIN.workers.dev/api/health`

Response:
```json
{
  "status": "ok",
  "app": "Connect",
  "version": "1.2.0",
  "databaseConnected": true,
  "timestamp": "2026-11-20T22:30:00.000Z"
}
```

---

## 🔒 Security Best Practices Implemented
- **Smart 2FA / OTP Routing**: Agar 2FA active ho to Email OTP completely bypass ho jata he (no OTP email sent) aur direct Google Authenticator code se login hota he. Agar 2FA active na ho to secure 6-digit Email OTP verify hota he.
- **No Hardcoded Backdoors**: Real cryptographic OTP generation and TOTP (RFC 6238) verification.
- **HMAC Session Tokens**: Cryptographically signed sessions stored in Cloudflare KV with auto-expiry.
- **Account Lockout Protection**: Auto-lockout after 5 failed verification attempts to prevent brute-force attacks.
- **Flexible Origin CORS**: Auto-allows development servers (`localhost:*`, `127.0.0.1:*`) while enforcing domain restrictions in production.
- **D1 Parameterized Queries**: Strict SQL injection protection with parameter binding on all queries.
- **Data Sanitization**: Frontend HTML escaping on all dynamic data renderers to prevent XSS.
