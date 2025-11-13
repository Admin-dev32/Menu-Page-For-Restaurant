# Bako Business Branding – Server

Express backend that powers Stripe Checkout and Subscription sessions for the Bako Business Branding digital menu storefront.

## Getting started

```bash
cp .env.example .env
npm install
npm start
```

The server listens on `PORT` (defaults to `3000`). Update environment variables to match your deployment.

## Environment variables

- `STRIPE_SECRET_KEY` – Your Stripe secret key.
- `STRIPE_PUBLISHABLE_KEY` – The publishable key surfaced to the frontend.
- `FRONTEND_URL` – Base URL used for redirecting back to the static frontend.
- `BACKEND_URL` – Public URL where this API is hosted. Used by the frontend to call `/config` when hosted separately.

## Routes

- `GET /config` – Returns the Stripe publishable key for the frontend.
- `GET /pricing` – Serves the validated pricing table sourced from `shared/pricing.json`.
- `POST /create-checkout-session` – Creates a Stripe Checkout session for one-time setup fees.
- `POST /create-subscription-session` – Creates a Stripe Checkout session for monthly subscriptions on eligible packages.

## Deployment notes

- **Render**: Create a Web Service, add the variables above, and set the start command to `npm start`.
- **Local**: Use `npm run dev` for live reload during development.

## Security considerations

- All pricing is validated server-side via the shared `pricing.js` module.
- The API returns only session IDs to the client to complete checkout via Stripe.js.
- Ensure HTTPS is enforced in production so Stripe redirects function as expected.
