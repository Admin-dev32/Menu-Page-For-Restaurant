const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const Stripe = require('stripe');
const PRICING = require('../shared/pricing.json');

dotenv.config();

const app = express();
const stripe = Stripe(process.env.STRIPE_SECRET_KEY || '');
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:4173';

app.use(cors({ origin: process.env.FRONTEND_URL || '*', credentials: false }));
app.use(express.json());

const OPTION_LABELS = {
  option1: 'Standard Menu Setup',
  option2: 'Interactive Menu Setup',
  option3: 'Online Store Setup'
};

app.get('/config', (req, res) => {
  res.json({ publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null });
});

app.get('/pricing', (_req, res) => {
  res.json({ pricing: getPricingSnapshot() });
});

app.post('/create-checkout-session', async (req, res) => {
  try {
    const { optionId, itemRange, locale } = req.body || {};
    const validation = validateSelection(optionId, itemRange);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.message });
    }

    const { amount } = validation;
    ensureStripeConfigured();

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: OPTION_LABELS[optionId] || 'Menu Setup',
              metadata: {
                optionId,
                itemRange
              }
            },
            unit_amount: amount * 100
          },
          quantity: 1
        }
      ],
      metadata: { optionId, itemRange },
      locale: normalizeLocale(locale),
      success_url: `${FRONTEND_URL.replace(/\/$/, '')}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_URL.replace(/\/$/, '')}/cancel.html`
    });

    res.json({ sessionId: session.id });
  } catch (error) {
    console.error('Error creating checkout session', error);
    res.status(500).json({ error: 'Unable to create checkout session' });
  }
});

app.post('/create-subscription-session', async (req, res) => {
  try {
    const { optionId, locale } = req.body || {};
    if (!optionId || !PRICING[optionId] || !PRICING[optionId].monthly) {
      return res.status(400).json({ error: 'Subscription unavailable' });
    }

    const monthlyAmount = PRICING[optionId].monthly;
    ensureStripeConfigured();

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            recurring: { interval: 'month' },
            product_data: {
              name: `${OPTION_LABELS[optionId] || 'Menu'} Monthly Subscription`,
              metadata: { optionId }
            },
            unit_amount: monthlyAmount * 100
          },
          quantity: 1
        }
      ],
      metadata: { optionId, billing: 'monthly' },
      locale: normalizeLocale(locale),
      success_url: `${FRONTEND_URL.replace(/\/$/, '')}/success.html`,
      cancel_url: `${FRONTEND_URL.replace(/\/$/, '')}/cancel.html`
    });

    res.json({ sessionId: session.id });
  } catch (error) {
    console.error('Error creating subscription session', error);
    res.status(500).json({ error: 'Unable to create subscription session' });
  }
});

app.get('/', (_req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

function validateSelection(optionId, itemRange) {
  if (!optionId || !itemRange) {
    return { valid: false, message: 'Missing selection' };
  }

  const optionPricing = PRICING[optionId];
  if (!optionPricing) {
    return { valid: false, message: 'Invalid option' };
  }

  const amount = optionPricing[itemRange];
  if (!amount) {
    return { valid: false, message: 'Invalid item range' };
  }

  return { valid: true, amount };
}

function normalizeLocale(locale) {
  if (typeof locale !== 'string') return undefined;
  return locale.startsWith('es') ? 'es' : 'en';
}

function ensureStripeConfigured() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('Stripe secret key is not configured');
  }
}

function getPricingSnapshot() {
  return Object.fromEntries(
    Object.entries(PRICING).map(([optionId, tiers]) => [optionId, { ...tiers }])
  );
}
