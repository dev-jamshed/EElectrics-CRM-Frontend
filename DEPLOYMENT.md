# Frontend Deployment Guide (Hostinger & Vercel)

This guide covers deploying **E Electrics CRM Frontend** to production on **Hostinger Web Hosting** (`newcrm.eelectrics.co.uk` → `crmbackend.eelectrics.co.uk`) or **Vercel**.

---

## Architecture Overview (Hostinger Setup)

Use **one domain** with **two free subdomains** on your Hostinger plan:

| Service | Subdomain | Type |
|---|---|---|
| **Frontend** (`EElectrics-CRM-Frontend`) | `https://newcrm.eelectrics.co.uk` | Static React Build (`dist/` + `.htaccess`) |
| **Backend** (`EElectrics-CRM-Backend`) | `https://crmbackend.eelectrics.co.uk` | Node.js Web App / LiteSpeed `lsnode.js` |

---

## Option 1: Deploy on Hostinger Web Hosting

### Method A: Automated / Git Deployment via hPanel
1. Log in to **Hostinger hPanel → Websites → Add Website → Web App (Node.js / Vite)**.
2. Assign your subdomain (e.g., `newcrm.eelectrics.co.uk`).
3. Connect GitHub repository **`dev-jamshed/EElectrics-CRM-Frontend`** (`master` branch).
4. Configure build settings:
   - **Build Command:** `npm install && npm run build`
   - **Output / Publish Directory:** `dist`
5. Add Environment Variable before building:
   ```env
   VITE_API_URL=https://crmbackend.eelectrics.co.uk/api
   ```
6. Deploy — Vite automatically copies `public/.htaccess` into `dist/.htaccess` so React Router URLs work properly on browser reload.

### Method B: Manual Build / Subdomain Root Serving (`dist/`)
If deploying inside a subdomain directory directly:

```bash
# Build production bundle pointing to live backend
VITE_API_URL=https://crmbackend.eelectrics.co.uk/api npm run build
```

Upload all contents inside `dist/` (including `.htaccess`) directly into your subdomain folder, or rewrite subdomain requests into `/dist/` via root `.htaccess`.

---

## Option 2: Deploy on Vercel

1. Import **`dev-jamshed/EElectrics-CRM-Frontend`** in Vercel.
2. Set Framework Preset to **Vite**.
3. Add Environment Variable:
   ```env
   VITE_API_URL=https://crmbackend.eelectrics.co.uk/api
   ```
4. Deploy. Add a `vercel.json` rewrite rule only if you notice 404 on direct route refreshes:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

---

## Post-Deploy Verification Checklist

1. Open `https://newcrm.eelectrics.co.uk` and verify SSL padlock + login screen load cleanly.
2. Refresh a nested route such as `/documents/new/INVOICE` to confirm `.htaccess` SPA rewrite works.
3. Open Browser DevTools → **Network** tab and confirm API calls go to `https://crmbackend.eelectrics.co.uk/api/...` with no CORS errors (`WEB_ORIGIN` on the backend must match `https://newcrm.eelectrics.co.uk`).
4. Test UK Post Code search (`RM15 5DS`) on a document form and verify all street addresses load.
