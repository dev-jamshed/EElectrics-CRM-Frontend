# E Electrics CRM — Frontend

Modern React 18 Single Page Application for **E Electrics Ltd** electrical contracting operations — built with Vite, TypeScript, Tailwind CSS, Shadcn/Radix UI primitives, TanStack React Query, and Recharts.

---

## Key Features

- **Modern Dashboard & Overview:** Real-time KPI summary cards, 12-month revenue analytics, daily job queues, and workflow status tracking.
- **Bookings, Quotations & Invoices:**
  - Sequential document numbering (`BKG-XXXX`, `QTN-XXXX`, `INV-XXXX`) with full revision history & one-click cloning.
  - Drag-and-drop line items (`@dnd-kit`), Labour/Material breakdown, discounts, and live subtotal calculation.
  - **Custom Partial Payment Links:** Request an optional partial/deposit amount on invoices (`Payment Link Amount (£)`) while retaining remaining balance for future settlement.
  - **Direct Client Creation:** Select an existing client or enter First & Last Name directly on any document form to create and link the client automatically.
  - **Optional Site / Occupier Details:** Toggleable separate property & tenant contact details with dedicated postcode lookup.
- **UK Post Code House Selector (`AddressSelector`):** Two-step Woosmap postcode lookup returning all individual properties on a street in a dropdown while keeping the address line editable.
- **Integrated Mailbox:** Two-way webmail UI with folder navigation, attachment support, canned snippets, and real-time Server-Sent Events (SSE) inbox notifications.
- **Client Analytics:** Client detail timelines, document history, and payment breakdown charts.
- **Public Customer Portals:** Shareable booking confirmation page (`/booking-confirmation/:token`) and Stripe payment flow.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 18 + TypeScript 5.6 |
| Build Tool | Vite 5 |
| Styling | Tailwind CSS 3.4 + Radix UI + Lucide Icons |
| Data Fetching | TanStack React Query v5 + Axios |
| Charts & Tables | Recharts v3 + TanStack Table v8 |
| Drag & Drop | `@dnd-kit/core` + `@dnd-kit/sortable` |
| Routing | React Router DOM v6 |

---

## Project Structure

```text
├── public/
│   ├── .htaccess               # Apache / LiteSpeed SPA rewrite rules (Hostinger ready)
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── app/                    # Router and frosted-glass application shell
│   ├── components/             # UI primitives, dialogs, PDF preview, data tables
│   ├── features/
│   │   ├── addresses/          # Post Code house lookup & AddressSelector component
│   │   ├── auth/               # Login screen & token auth context
│   │   ├── bookings/           # Public customer booking confirmation view
│   │   ├── clients/            # Client directory & client detail analytics
│   │   ├── custom-mails/       # Standalone custom email composer
│   │   ├── dashboard/          # Main KPI dashboard & activity overview
│   │   ├── documents/          # Bookings/Quotes/Invoices CRUD, forms, detail views
│   │   ├── mailbox/            # IMAP/SMTP webmail client with SSE updates
│   │   ├── settings/           # Company branding, NAPIT info, team accounts
│   │   └── templates/          # Reusable email & notes snippets
│   ├── lib/                    # Axios client (`crmApi`) and utilities
│   └── types/                  # Shared TypeScript domain interfaces
├── .env.example                # Environment variable template
├── DEPLOYMENT.md               # Hostinger & Vercel live deployment guide
└── package.json
```

---

## Local Development

### 1. Prerequisites
- **Node.js** `>= 20` (recommended LTS `20` or `22`)
- Running instance of **E Electrics CRM Backend** (`EElectrics-CRM-Backend`)

### 2. Installation & Setup

```bash
# Clone repository
git clone https://github.com/dev-jamshed/EElectrics-CRM-Frontend.git
cd EElectrics-CRM-Frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env
```

Update `.env` to point to your backend API base URL:

```env
VITE_API_URL=http://localhost:4000/api
```

### 3. Run Development Server

```bash
npm run dev
```

App runs at `http://localhost:5173`.

---

## Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Starts Vite development server with HMR (`--host 0.0.0.0`) |
| `npm run build` | Runs TypeScript check (`tsc -b`) and builds production bundle to `dist/` |
| `npm run preview` | Previews the built `dist/` bundle locally |
| `npm run lint` | Runs ESLint across `src/**/*.{ts,tsx}` |

---

## Deployment

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for complete step-by-step instructions to deploy live on **Hostinger Web Hosting** (recommended subdomain `crm.yourdomain.com`) or **Vercel**.
