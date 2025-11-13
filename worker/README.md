# Cloudflare Worker API

This Worker mirrors the Express server endpoints using the Fetch API to talk to Stripe. Deploy with `wrangler` to provide a serverless option.

## Endpoints

- `POST /worker/create-checkout-session` *(also available at `/create-checkout-session` for backward compatibility)*
- `POST /worker/create-subscription-session` *(also available at `/create-subscription-session`)*
- `GET /worker/config` *(also available at `/config`)*
- `GET /worker/pricing` *(also available at `/pricing`)*

## Setup

1. Install Wrangler: `npm install -g wrangler`.
2. Authenticate: `wrangler login`.
3. Copy `wrangler.toml` and update `vars` or use `wrangler secret put STRIPE_SECRET_KEY` to store your Stripe secret key.
4. Deploy with `wrangler deploy`.

## Environment variables

- `STRIPE_SECRET_KEY` (secret) – Stripe secret key.
- `STRIPE_PUBLISHABLE_KEY` – Publishable key to expose to the frontend.
- `FRONTEND_URL` – URL where the static frontend lives for redirect links.
