# 🚀 Connect Module — Standalone CRM & Marketing Engine

> **A reusable, plug-and-play communication, lead capture, and multi-channel campaign module designed to be dropped directly into ANY project or domain.**

---

## 📌 Overview

**Connect** is a modular, zero-maintenance CRM and marketing suite built to eliminate the need for re-building contact managers, email campaign engines, lead capture forms, and admin authentication across multiple projects. 

Last updated and modernized with enterprise security, responsive UI polish, and serverless Cloudflare architecture.

### ✨ Key Capabilities
- **📊 Real-time Dashboard**: Overview of lead counts, conversion metrics, campaign delivery rates, and recent system activities.
- **📥 Lead & Inquiry Manager**: Public lead capture (`inquiry.html` or external website integration) with Turnstile bot protection and status tracking.
- **👥 Contacts Directory**: Full contact lifecycle management with a **3-step CSV Import Wizard** (Upload → Column Mapping → Validation).
- **✉️ Email Campaign Studio**: Visual builder, custom HTML templates, preview modes (Desktop & Mobile), scheduled batch jobs, and test email dispatching via **Resend API**.
- **💬 WhatsApp Campaign Studio**: Multi-template campaign manager with delivery and read-rate tracking.
- **🛡️ Smart 2-Step Authentication**:
  - **2FA Active**: Email OTP is completely bypassed (no email sent). User verifies directly with their Google Authenticator app (RFC 6238 TOTP).
  - **2FA Inactive**: A secure 6-digit cryptographic OTP is sent to the admin's email and verified directly.
- **🔔 Live Notifications & Settings**: System audit logs, dynamic branding customizer, and 2FA self-service configuration.

---

## 🏗️ Architecture & Tech Stack

```text
┌────────────────────────────────────────────────────────┐
│                    Frontend Client                     │
│   Static HTML5 • Modern CSS3 • Pure Vanilla ES6+ JS    │
│   (Works on XAMPP, Apache, Nginx, Vercel, or Netlify)  │
└───────────────────────────┬────────────────────────────┘
                            │ HTTPS / REST API
                            ▼
┌────────────────────────────────────────────────────────┐
│               Cloudflare Worker (Backend)              │
│   Fast, global, serverless JavaScript execution        │
├───────────────────────────┬────────────────────────────┤
│  Cloudflare D1 (SQL)      │  Cloudflare KV (Cache)     │
│  - Contacts & Inquiries   │  - HMAC Session Tokens     │
│  - Campaign Logs & Jobs   │  - 2FA Secrets & Rate Limit│
│  - Admin Whitelist Users  │  - App Configuration Cache │
└───────────────────────────┴────────────────────────────┘
```

---

## 📦 Instant Installation & Setup Guide

Is module ko kisi bhi project me lagana bahut simple he. Niche diye gaye steps follow kare:

### Step 1: Copy `connect` Folder into Your Project
Apne project directory me `connect` folder ko copy-paste kare:

```text
your-project/
  └── connect/           <-- (Ye pura module yaha paste kare)
       ├── index.html    (Admin Login with Smart OTP / 2FA)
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
       ├── js/config.js  <-- (Yaha backend Worker URL set kare)
       └── worker/       <-- (Cloudflare Worker backend)
```

---

### Step 2: Cloudflare Resources Create Kare (One-Time)
Terminal open kare aur `connect/worker` folder me jaye:

```bash
cd connect/worker
npm install
```

Make sure Wrangler CLI is logged in:
```bash
npx wrangler login
```

Required Cloudflare serverless resources create kare:
```bash
# 1. D1 Database banaye
npx wrangler d1 create connect-db

# 2. KV Cache & Session Store banaye
npx wrangler kv namespace create connect-cache

# 3. R2 Asset Bucket banaye (Optional - image uploads ke liye)
npx wrangler r2 bucket create connect-assets
```
> **Note**: Command execution ke baad terminal me jo **Database ID** aur **KV Namespace ID** print ho, unhe copy kar le.

---

### Step 3: `wrangler.toml` Me Bindings Update Kare
[connect/worker/wrangler.toml](file:///c:/xampp/htdocs/connect/worker/wrangler.toml) file open kare aur Step 2 ki IDs paste kare:

```toml
name = "connect-worker"
main = "src/worker.js"
compatibility_date = "2024-05-01"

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
D1 database me 14 essential tables create karne ke liye command chalaye:

```bash
# Remote Cloudflare database par schema execute kare:
npm run db:seed:remote
```
*(Offline development ke liye `npm run db:seed:local` chala sakte he).*

Agar aapko pehle se hi apna admin email whitelist karna ho, to [schema/schema.sql](file:///c:/xampp/htdocs/connect/schema/schema.sql) me line 34 par apna email update kar sakte he:
```sql
INSERT INTO admin_users (email, name, role) VALUES ('admin@yourdomain.com', 'Admin User', 'superadmin');
```

---

### Step 5: Worker Secrets Set Kare
Terminal me secure keys set kare:

```bash
# 1. Cryptographic Session Signature Secret
openssl rand -base64 32 | npx wrangler secret put SESSION_SECRET

# 2. Resend API Key (https://resend.com se free key generate kare)
npx wrangler secret put RESEND_API_KEY

# 3. Cloudflare Turnstile Secret (Optional - bot protection ke liye)
npx wrangler secret put TURNSTILE_SECRET_KEY
```

---

### Step 6: Worker Deploy Kare
```bash
npx wrangler deploy
```
Deploy hone ke baad terminal aapko live API endpoint dega:
`https://connect-worker.YOUR-SUBDOMAIN.workers.dev`

---

### Step 7: Frontend `js/config.js` Update Kare
[connect/js/config.js](file:///c:/xampp/htdocs/connect/js/config.js) open kare aur live Worker URL paste kare:

```javascript
const CONFIG = {
  APP_NAME: "Your Brand Name",
  API_BASE_URL: "https://connect-worker.YOUR-SUBDOMAIN.workers.dev",
  TURNSTILE_SITE_KEY: "", // Optional Cloudflare Turnstile site key
  VERSION: "1.2.0",
};
```

**Ho Gaya! 🎉**  
Ab browser me `index.html` open kare aur whitelisted email se sign-in kare!

---

## 🔐 Smart Authentication Logic (OTP vs 2FA)

Login workflow ko automatically optimize kiya gaya he taaki redundant steps na ho:

| User 2FA Status | Login Action | Resulting Flow |
|---|---|---|
| **2FA Active (Enabled)** | Email enter karke "Send Code" par click kare | **Email OTP completely bypass ho jata he** (no email sent). User se directly **Google Authenticator (6-digit TOTP)** code maanga jata he aur direct login hota he. |
| **2FA Inactive (Disabled)** | Email enter karke "Send Code" par click kare | Resend API ke through secure **6-digit Email OTP** dispatch hota he aur OTP verify karke direct login hota he. |

---

## 💻 Local Offline Development (Without Cloudflare Deployment)

Bina cloudflare pe deploy kiye apne computer par full testing karne ke liye:

1. **Local Worker Start Kare**:
   ```bash
   cd connect/worker
   npm run dev
   ```
   *Worker local server `http://127.0.0.1:8787` par start ho jayega.*

2. **Frontend Config Update Kare**:
   In [connect/js/config.js](file:///c:/xampp/htdocs/connect/js/config.js):
   ```javascript
   API_BASE_URL: "http://127.0.0.1:8787"
   ```

3. **Dev OTP Feature**:
   Local testing me email aane ka wait karne ki zaroorat nahi he; OTP browser developer console (`F12`) aur API response me auto-display ho jata he!

---

## 🌐 Public Lead Capture Integration

Apni kisi bhi website ya landing page ke HTML contact form se leads direct Connect database me save karne ke liye:

```javascript
fetch("https://connect-worker.YOUR-SUBDOMAIN.workers.dev/api/inquiries", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    firstName: "John",
    surname: "Doe",
    email: "john@example.com",
    phone: "9876543210",
    inquiryType: "Web Inquiry",
    interestedProject: "Project Alpha",
    message: "Interested in booking a consultation."
  })
})
.then(res => res.json())
.then(data => console.log("Lead captured:", data));
```

---

## 🩺 System Diagnostic & Health Check

Kisi bhi samay apne deployed worker aur database connection ki live health check karne ke liye:

`GET https://connect-worker.YOUR-SUBDOMAIN.workers.dev/api/health`

**Sample Response**:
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

## 📁 Project Directory Map

```text
connect/
├── index.html               # Admin Login (Email OTP / Authenticator 2FA)
├── dashboard.html           # Analytics & Metrics Hub
├── contacts.html            # Contact Directory & 3-Step CSV Import Wizard
├── email-campaign.html      # Email Campaigns & Scheduled Queue Manager
├── email-template.html      # Email Template Studio & Previewer
├── whatsapp-campaign.html   # WhatsApp Campaign Engine
├── whatsapp-template.html   # WhatsApp Template Designer
├── inquiry.html             # Standalone Sales Lead Capture Form
├── users.html               # Admin Users & Whitelist Access Management
├── settings.html            # General, Security, 2FA & Branding Settings
├── notifications.html       # System Notification Center
├── profile.html             # Admin Profile Details
├── js/
│   ├── api.js               # Universal API Client with Auth Interceptor
│   ├── config.js            # Frontend Configuration (Worker URL)
│   ├── config.example.js    # Blank Config Template
│   ├── admin.js             # Login & 2FA State Controller
│   ├── contacts.js          # CSV Wizard & Contacts Engine
│   ├── campaigns.js         # Campaign Queue Controller
│   ├── template.js          # Live Template Editor
│   └── dashboard.js         # Metrics Renderer
├── css/                     # Production Modular Stylesheets
├── images/                  # Standard Assets & Favicons
├── schema/
│   └── schema.sql           # Full 14-Table D1 SQL Schema with Seed Data
└── worker/
    ├── src/
    │   ├── routes/          # Modular API Routes (auth, contacts, campaigns, etc.)
    │   ├── middleware/      # HMAC Session Auth Middleware
    │   └── worker.js        # Main Request Router & CORS Handler
    ├── wrangler.toml        # Cloudflare Bindings Configuration
    └── package.json         # Worker Scripts & Dependencies
```

---

## 📄 License
Internal modular component — authorized for use across all project environments.
