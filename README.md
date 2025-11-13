# Bako Business Branding – Digital Menu Platform

A bilingual "Liquid Glass" marketing site for restaurants to purchase digital menu services with secure Stripe Checkout. Includes a static frontend, Express backend, and Cloudflare Worker alternative.

## Project structure

```
/frontend
  index.html
  success.html
  cancel.html
  policy.html
  app.js
  translations.js
  styles.css
/server
  server.js
  package.json
  .env.example
  README.md
/shared
  pricing.json
/worker
  worker.js
  wrangler.toml
  README.md
```

## Features

- English/Spanish language toggle with localStorage persistence.
- Responsive glassmorphism UI with three service tiers and dynamic pricing.
- Secure Stripe Checkout sessions for setup fees and optional subscriptions.
- Dedicated success, cancel, and policy pages with bilingual content.
- Shared pricing data for backend and Worker deployments.

## Prerequisites

- Node.js 18+
- Stripe account with test keys
- (Optional) Wrangler CLI for Cloudflare Worker deployments

## Running locally

### 1. Frontend

The frontend is static. Serve with any HTTP server or an npm script such as:

```bash
cd frontend
npx serve . -l 4173
```

### 2. Express server

```bash
cd server
cp .env.example .env
# update STRIPE keys and URLs in .env
npm install
npm start
```

> Tip: combine the install and start commands during setup with `npm install && npm start`.

By default the server listens on `http://localhost:3000` and exposes:

- `GET /config`
- `GET /pricing`
- `POST /create-checkout-session`
- `POST /create-subscription-session`

Update `FRONTEND_URL` in `.env` so redirect URLs point to the static site.

### Stripe configuration

1. Create a Stripe account and obtain test keys.
2. Set `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` in `.env`.
3. Add your local frontend URL (e.g., `http://localhost:4173`) to the list of allowed redirect URLs in your Stripe Dashboard if required.

### Environment reference

```ini
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
FRONTEND_URL=http://localhost:4173
BACKEND_URL=http://localhost:3000
```

The frontend automatically calls `/config` on the backend to retrieve the publishable key for Stripe.js and `/pricing` to load the authoritative setup fees.

## Pricing logic

- `shared/pricing.json` stores the canonical pricing table for all deployments.
- The Express server and Cloudflare Worker both import this file, validate user selections, and expose a read-only `GET /pricing` endpoint for the frontend to display prices.
- Frontend selection controls never trust client-side values—they simply display the server-sourced data and rely on `/create-checkout-session` or `/create-subscription-session` to calculate totals securely.

## Language toggle & localization

- All copy lives in `frontend/translations.js` as English (`en`) and Spanish (`es`) dictionaries.
- Clicking the language toggle swaps dictionaries instantly and persists the choice in `localStorage` (`bbb-lang`).
- Currency values reuse the active locale so prices render as `$15` in English and `$15` (es-MX format) in Spanish without reloading the page.

## Deploying

### Hostinger (Frontend)

1. Upload the contents of `/frontend` to your hosting root or configure Hostinger’s file manager to point to the directory.
2. Enable HTTPS so Stripe redirects stay secure.
3. Update the backend `.env` (`FRONTEND_URL`) and Worker `wrangler.toml` to reference the Hostinger domain.
4. If the backend lives on a different domain, set `window.BBB_API_BASE = 'https://your-backend.example.com';` before loading `app.js` so the frontend knows where to call the API.

### Render (Backend)

1. Create a new Web Service from the `/server` directory.
2. Set environment variables (`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `FRONTEND_URL`, `BACKEND_URL`).
3. Use `npm install && npm start` as the start command to ensure dependencies are present.
4. Expose HTTPS; Stripe callbacks require a secure origin.

### Cloudflare Worker

1. Navigate to `/worker`.
2. Run `wrangler secret put STRIPE_SECRET_KEY` to store the secret.
3. Set additional vars via `wrangler.toml` or `wrangler kv`.
4. Deploy with `wrangler deploy`.

Endpoints are available at `/worker/*` (e.g., `/worker/create-checkout-session`) for production routing, with non-prefixed equivalents retained for local parity.

Ensure the frontend uses the appropriate API base (Render URL or Worker URL) when hosted separately. You can set `window.BBB_API_BASE` before loading `app.js` (for example in a small inline script) to point to your hosted API if it lives on a different domain.

## Accessibility & SEO

- WCAG-friendly contrast and reduced motion support.
- Semantic HTML with ARIA labels for dynamic elements.
- Meta description and Open Graph tags for social sharing.

## Testing Stripe

Use Stripe test cards such as `4242 4242 4242 4242` with any future expiry and CVC `123` to complete checkout in test mode.
