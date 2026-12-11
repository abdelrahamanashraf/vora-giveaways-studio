# VORA | Beyond the Ordinary — Live Giveaway Mockup Studio

An iOS Liquid Glass corporate giveaway studio for **VORA** (`@vora.39`) with a **100% client-side, zero-API-key** perspective logo mockup engine, bilingual **English / Arabic (RTL)** support, and a full password-protected **`/admin`** dashboard.

## Features

- **Zero API Keys / Zero LLMs**: Runs 100% in the browser using HTML5 Canvas projective homography (4-corner perspective warp), border flood-fill background removal, and realistic print finish synthesis (`Smart Auto`, `Original`, `White Print`, `Silver Laser`, `Gold Foil`, `Charcoal`).
- **20 Pre-Calibrated Giveaway Items**: Includes multi-zone branding across the Executive Gift Box Set and Summer Resort Set, plus Tech, Drinkware, Office, Apparel, and Accessories.
- **Interactive Fine-Tuning**: Click any item to drag-position, resize, rotate, change finish, or download high-resolution PNG mockups.
- **Bulk Export & Conversion**: Download all or shortlisted mockups as a **ZIP** or a branded **VORA Catalog Sheet**, and send pre-filled quote requests straight to WhatsApp (`+20 111 538 5058`) or Instagram (`@vora.39`).
- **Built-in `/admin` Panel**:
  - Username & password authentication (configurable via `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables, and changeable inside `/admin` → Brand & Settings).
  - Add/edit/hide/delete products and upload new photos.
  - Visual **4-Corner Print-Zone Editor** with live sample logo preview and multi-zone support.
  - Edit brand logo, taglines, Instagram handle, and WhatsApp number.
  - Track incoming client quote requests and update statuses (`New`, `Contacted`, `Quoted`, `Closed`).

## Quick Start

```bash
# Development (runs Express API on :3001 + Vite frontend on :5173)
npm run dev

# Production build & single-port server (http://localhost:3001)
npm run build
npm start
```

Open:
- Storefront: `http://localhost:5173` (dev) or `http://localhost:3001` (production)
- Admin Panel: `/admin`
