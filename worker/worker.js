import PRICING from '../shared/pricing.json' assert { type: 'json' };

const OPTION_LABELS = {
  option1: 'Standard Menu Setup',
  option2: 'Interactive Menu Setup',
  option3: 'Online Store Setup'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = normalizePath(url.pathname);

    if (request.method === 'OPTIONS') {
      return handleOptions();
    }

    if (pathname === '/config' && request.method === 'GET') {
      return jsonResponse({ publishableKey: env.STRIPE_PUBLISHABLE_KEY || null });
    }

    if (pathname === '/pricing' && request.method === 'GET') {
      return jsonResponse({ pricing: getPricingSnapshot() });
    }

    if (pathname === '/create-checkout-session' && request.method === 'POST') {
      const body = await safeJson(request);
      const validation = validateSelection(body?.optionId, body?.itemRange);
      if (!validation.valid) {
        return jsonResponse({ error: validation.message }, 400);
      }
      try {
        const sessionId = await createCheckoutSession(env, body.optionId, body.itemRange, validation.amount, body?.locale);
        return jsonResponse({ sessionId });
      } catch (error) {
        console.error('Worker checkout error', error);
        return jsonResponse({ error: 'Unable to create checkout session' }, 500);
      }
    }

    if (pathname === '/create-subscription-session' && request.method === 'POST') {
      const body = await safeJson(request);
      const optionId = body?.optionId;
      if (!optionId || !PRICING[optionId] || !PRICING[optionId].monthly) {
        return jsonResponse({ error: 'Subscription unavailable' }, 400);
      }
      try {
        const sessionId = await createSubscriptionSession(env, optionId, PRICING[optionId].monthly, body?.locale);
        return jsonResponse({ sessionId });
      } catch (error) {
        console.error('Worker subscription error', error);
        return jsonResponse({ error: 'Unable to create subscription session' }, 500);
      }
    }

    return jsonResponse({ status: 'ok' });
  }
};

function handleOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

function normalizePath(pathname) {
  const trimmed = pathname.replace(/\/$/, '');
  if (trimmed === '/worker') {
    return '/';
  }
  const workerPrefixed = trimmed.startsWith('/worker/') ? trimmed.slice(7) : trimmed;
  return workerPrefixed === '' ? '/' : workerPrefixed;
}

async function safeJson(request) {
  try {
    return await request.json();
  } catch (error) {
    return null;
  }
}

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

async function createCheckoutSession(env, optionId, itemRange, amount, locale) {
  const params = new URLSearchParams();
  params.append('mode', 'payment');
  params.append('payment_method_types[0]', 'card');
  params.append('line_items[0][price_data][currency]', 'usd');
  params.append('line_items[0][price_data][product_data][name]', OPTION_LABELS[optionId] || 'Menu Setup');
  params.append('line_items[0][price_data][product_data][metadata][optionId]', optionId);
  params.append('line_items[0][price_data][product_data][metadata][itemRange]', itemRange);
  params.append('line_items[0][price_data][unit_amount]', String(amount * 100));
  params.append('line_items[0][quantity]', '1');
  params.append('metadata[optionId]', optionId);
  params.append('metadata[itemRange]', itemRange);
  const normalizedLocale = normalizeLocale(locale);
  if (normalizedLocale) {
    params.append('locale', normalizedLocale);
  }
  const frontend = (env.FRONTEND_URL || 'https://example.com').replace(/\/$/, '');
  params.append('success_url', `${frontend}/success.html?session_id={CHECKOUT_SESSION_ID}`);
  params.append('cancel_url', `${frontend}/cancel.html`);

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Stripe error: ${text}`);
  }

  const data = await response.json();
  return data.id;
}

async function createSubscriptionSession(env, optionId, monthlyAmount, locale) {
  const params = new URLSearchParams();
  params.append('mode', 'subscription');
  params.append('payment_method_types[0]', 'card');
  params.append('line_items[0][price_data][currency]', 'usd');
  params.append('line_items[0][price_data][recurring][interval]', 'month');
  params.append(
    'line_items[0][price_data][product_data][name]',
    `${OPTION_LABELS[optionId] || 'Menu'} Monthly Subscription`
  );
  params.append('line_items[0][price_data][product_data][metadata][optionId]', optionId);
  params.append('line_items[0][price_data][unit_amount]', String(monthlyAmount * 100));
  params.append('line_items[0][quantity]', '1');
  params.append('metadata[optionId]', optionId);
  params.append('metadata[billing]', 'monthly');
  const normalizedLocale = normalizeLocale(locale);
  if (normalizedLocale) {
    params.append('locale', normalizedLocale);
  }
  const frontend = (env.FRONTEND_URL || 'https://example.com').replace(/\/$/, '');
  params.append('success_url', `${frontend}/success.html`);
  params.append('cancel_url', `${frontend}/cancel.html`);

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Stripe error: ${text}`);
  }

  const data = await response.json();
  return data.id;
}

function normalizeLocale(locale) {
  if (typeof locale !== 'string') return undefined;
  return locale.startsWith('es') ? 'es' : 'en';
}

function getPricingSnapshot() {
  return Object.fromEntries(
    Object.entries(PRICING).map(([optionId, tiers]) => [optionId, { ...tiers }])
  );
}
