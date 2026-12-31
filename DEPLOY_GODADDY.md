# Deploying AuraNav Marine Pilot to GoDaddy — `https://ootoout.com/ar`

This guide uses the **Build Locally → Upload Lightweight Bundle** workflow so you never need to install `firebase`, `vite`, `react`, or `typescript` on your VPS (cutting server `node_modules` from ~17,000 files down to ~1,300 files so you avoid cPanel file/inode limits).

---

## 1. Clean Up Any Old Failed Upload on the VPS

If you previously uploaded the full project to `public_html/ar` and hit the user file limit, remove it (keeping any other unrelated websites in `public_html` untouched):

```bash
rm -rf ~/public_html/ar ~/.npm
quota -s
```

> **Security note:** Always host Node.js apps **outside** `public_html` (for example `/home/<cpanel-user>/auranav`) so Apache can never serve your `.env` file publicly.

---

## 2. Build the Deployment Bundle Locally (On Your Computer)

1. Make sure you have Node.js 20+ installed on your computer.
2. In the downloaded project folder on your computer, create a local `.env` file with your production **Google Maps** key so Vite embeds it into the frontend build:
   ```env
   VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
   ```
3. Run:
   ```bash
   npm install
   npm run build:cpanel
   ```
4. This creates a lightweight, ready-to-upload **`cpanel-deploy/`** folder containing only:
   - `dist/` — compiled static React frontend (includes Firebase Auth + Google Maps key)
   - `dist-server/server.mjs` — compiled Express backend
   - `app.cjs` — cPanel startup wrapper
   - `package.json` — server-only dependencies (`express`, `dotenv`, `@google/genai`)
   - `.env.example` — template for your server `.env`

---

## 3. Upload `cpanel-deploy/` to Your VPS

1. Zip the **contents** of `cpanel-deploy/` (so `app.cjs`, `package.json`, `dist/`, and `dist-server/` are at the top level of the zip).
2. Create a folder **outside** `public_html`:
   ```text
   /home/<cpanel-user>/auranav
   ```
3. Upload and extract the zip into `/home/<cpanel-user>/auranav` (via cPanel **File Manager** or `scp`).

---

## 4. Create `.env` on the VPS

Create `/home/<cpanel-user>/auranav/.env` with your server-side Gemini API key:

```env
NODE_ENV=production
PORT=3000
GEMINI_API_KEY=your_gemini_api_key_here
```

> `GEMINI_API_KEY` stays strictly on the server and is never sent to the browser.

---

## 5. Install Server Dependencies & Start the App in cPanel

### Option A: cPanel "Setup Node.js App" (Phusion Passenger)
1. Open **cPanel → Software → Setup Node.js App → Create Application**.
2. Configure:
   - **Node.js version:** `20.x` or `22.x`
   - **Application mode:** `Production`
   - **Application root:** `auranav`
   - **Application URL:** `ootoout.com/ar`
   - **Application startup file:** `app.cjs`
3. Click **Create**, then click **Run NPM Install** (only installs `express`, `dotenv`, and `@google/genai`).
4. Click **Restart**.

### Option B: SSH + PM2 + Apache Reverse Proxy
```bash
cd /home/<cpanel-user>/auranav
npm install --omit=dev
npm install -g pm2
pm2 start dist-server/server.mjs --name auranav --env production
pm2 save
pm2 startup
```

Then verify your live backend at:
```text
https://ootoout.com/ar/api/health
```
Expected response: `{"status":"ok"}`

---

## 6. Allowlist `https://ootoout.com` in Google Cloud & Firebase

1. **SSL Certificate (HTTPS):** Enable AutoSSL / HTTPS for `ootoout.com` and `www.ootoout.com` and redirect `http://` → `https://`.
2. **Firebase Authentication Authorized Domains:**
   - Firebase Console (`gen-lang-client-0592521220`) → **Authentication → Settings → Authorized domains** → add `ootoout.com` (and `www.ootoout.com`).
3. **Google Cloud OAuth Client:**
   - Google Cloud Console (`gen-lang-client-0592521220`) → **APIs & Services → Credentials** → Web OAuth Client (`966730161086-e9ptvqurhhvicha15s3bhu3kiheoko43.apps.googleusercontent.com`) → add `https://ootoout.com` under **Authorized JavaScript origins**.
4. **Google Maps API Key:**
   - Restrict by **Websites (HTTP referrers)**: `https://ootoout.com/*` and `https://www.ootoout.com/*`.
   - Restrict APIs to **Maps JavaScript API**.

---

## 7. Google Search Console Setup (`https://ootoout.com/ar`)

1. Open [Google Search Console](https://search.google.com/search-console) and verify **`ootoout.com`** as a **Domain property** (via DNS TXT record in GoDaddy DNS) or **`https://ootoout.com/ar`** as a **URL-prefix property**.
2. Submit your sitemap under **Indexing → Sitemaps**:
   ```text
   https://ootoout.com/ar/sitemap.xml
   ```
3. Open **URL Inspection**, paste `https://ootoout.com/ar`, confirm **User-declared canonical** shows `https://ootoout.com/ar`, and click **Request Indexing**.
4. Open **Indexing → Pages → Duplicate without user-selected canonical** and click **Validate Fix**.
