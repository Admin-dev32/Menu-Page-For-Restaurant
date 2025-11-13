(function () {
  const API_BASE = (function () {
    if (window.BBB_API_BASE) return window.BBB_API_BASE.replace(/\/$/, '');
    if (window.location && window.location.port === '4173') {
      return 'http://localhost:3000';
    }
    return '';
  })();

  const FALLBACK_PRICING = {
    option1: { '1-15': 75, '15-30': 135, '30-45': 200, '45-60': 300, monthly: 15 },
    option2: { '1-15': 150, '15-30': 299, '30-45': 450, '45-60': 599, monthly: 15 },
    option3: { '1-15': 450, '15-30': 600, '30-45': 750, '45-60': 1000, monthly: null }
  };

  const state = {
    lang: localStorage.getItem('bbb-lang') || 'en',
    publishableKey: null,
    stripe: null,
    pricing: sanitizePricing(FALLBACK_PRICING),
    pricingLoaded: false
  };

  document.addEventListener('DOMContentLoaded', () => {
    initLanguageToggle();
    applyTranslations(state.lang);
    hydrateYear();
    setupServiceCards();
    setupAuxiliaryPages();
    fetchPublishableKey();
    fetchPricing();
  });

  function initLanguageToggle() {
    const toggle = document.getElementById('languageToggle');
    if (!toggle) return;

    toggle.addEventListener('click', () => {
      state.lang = state.lang === 'en' ? 'es' : 'en';
      localStorage.setItem('bbb-lang', state.lang);
      applyTranslations(state.lang);
    });

    updateToggleLabel();
  }

  function updateToggleLabel() {
    const toggleLabel = document.getElementById('languageLabel');
    if (toggleLabel) {
      toggleLabel.textContent = state.lang === 'en' ? 'ES' : 'EN';
    }
  }

  function applyTranslations(lang) {
    state.lang = lang;
    if (!window.TRANSLATIONS) return;
    const strings = window.TRANSLATIONS[lang] || window.TRANSLATIONS.en || {};
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (Object.prototype.hasOwnProperty.call(strings, key)) {
        node.textContent = getTranslation(key, lang, strings);
      }
    });

    document.documentElement.lang = lang;
    updateToggleLabel();
    refreshSelectionDisplays();
    updateSubscriptionUI();
  }

  function hydrateYear() {
    const yearNode = document.getElementById('year');
    if (yearNode) {
      yearNode.textContent = new Date().getFullYear();
    }
  }

  function setupServiceCards() {
    const selects = document.querySelectorAll('[data-option-select]');
    selects.forEach((select) => {
      select.addEventListener('change', (event) => {
        const optionId = select.getAttribute('data-option-select');
        const value = event.target.value;
        updateOptionPricingUI(optionId, value);
      });
    });

    const checkoutButtons = document.querySelectorAll('.checkout');
    checkoutButtons.forEach((button) => {
      const optionId = button.getAttribute('data-checkout');
      if (optionId) {
        button.disabled = true;
        button.classList.add('disabled');
      }
      button.addEventListener('click', () => {
        const option = button.getAttribute('data-checkout');
        const range = button.getAttribute('data-selected-range');
        if (!option || !range) return;
        localStorage.setItem('bbb-last-option', option);
        createCheckoutSession(option, range).catch((error) => {
          console.error('Checkout error', error);
          alert(getTranslation('checkoutError'));
        });
      });
    });

    refreshSelectionDisplays();
  }

  function setupAuxiliaryPages() {
    const subscriptionButton = document.getElementById('subscriptionButton');
    if (!subscriptionButton) {
      return;
    }

    subscriptionButton.addEventListener('click', () => {
      if (!state.stripe) {
        alert(getTranslation('stripeNotReady'));
        return;
      }
      const option = localStorage.getItem('bbb-last-option');
      const monthly = option ? getOptionPricing(option)?.monthly : null;
      if (!option || typeof monthly !== 'number') {
        alert(getTranslation('subscriptionUnavailable'));
        return;
      }
      createSubscriptionSession(option).catch((error) => {
        console.error('Subscription error', error);
        alert(getTranslation('checkoutError'));
      });
    });

    updateSubscriptionUI();
  }

  async function fetchPublishableKey() {
    try {
      const response = await fetch(`${API_BASE}/config`);
      if (!response.ok) throw new Error('Network response not ok');
      const data = await response.json();
      if (data.publishableKey) {
        state.publishableKey = data.publishableKey;
        state.stripe = window.Stripe ? window.Stripe(state.publishableKey) : null;
      }
    } catch (error) {
      console.warn('Unable to fetch publishable key', error);
    }
  }

  async function fetchPricing() {
    try {
      const response = await fetch(`${API_BASE}/pricing`);
      if (!response.ok) {
        throw new Error('Unable to load pricing');
      }
      const data = await response.json();
      if (!data || !data.pricing) {
        throw new Error('Invalid pricing payload');
      }
      state.pricing = sanitizePricing(data.pricing);
      state.pricingLoaded = true;
      applyTranslations(state.lang);
    } catch (error) {
      console.warn('Falling back to local pricing data', error);
      state.pricing = sanitizePricing(FALLBACK_PRICING);
      state.pricingLoaded = false;
      refreshSelectionDisplays();
      updateSubscriptionUI();
    }
  }

  async function createCheckoutSession(optionId, itemRange) {
    if (!state.stripe) {
      alert(getTranslation('stripeNotReady'));
      return;
    }

    const payload = { optionId, itemRange, locale: state.lang };

    const response = await fetch(`${API_BASE}/create-checkout-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error('Failed to create session');
    }

    const data = await response.json();
    const result = await state.stripe.redirectToCheckout({ sessionId: data.sessionId });
    if (result.error) {
      throw result.error;
    }
  }

  async function createSubscriptionSession(optionId) {
    if (!state.stripe) {
      alert(getTranslation('stripeNotReady'));
      return;
    }

    const response = await fetch(`${API_BASE}/create-subscription-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId, locale: state.lang })
    });

    if (!response.ok) {
      throw new Error('Failed to create subscription session');
    }

    const data = await response.json();
    const result = await state.stripe.redirectToCheckout({ sessionId: data.sessionId });
    if (result.error) {
      throw result.error;
    }
  }

  function getTranslation(key, langOverride, providedStrings) {
    const langToUse = langOverride || state.lang;
    const strings = providedStrings || window.TRANSLATIONS?.[langToUse] || window.TRANSLATIONS?.en || {};
    const value = strings[key];
    if (typeof value === 'string') {
      return interpolate(value, langToUse);
    }
    return value || key;
  }

  function interpolate(text, lang) {
    if (typeof text !== 'string') return text;
    const amount = getMonthlyAmountForSubscriptions();
    const formattedAmount = typeof amount === 'number' ? formatCurrency(amount, lang) : formatCurrency(0, lang);
    return text.replace(/\{\{amount\}\}/g, formattedAmount);
  }

  function getOptionPricing(optionId) {
    if (!optionId) return null;
    return state.pricing?.[optionId] || null;
  }

  function getPricingValue(optionId, itemRange) {
    if (!optionId || !itemRange) return null;
    const optionPricing = getOptionPricing(optionId);
    const value = optionPricing ? optionPricing[itemRange] : null;
    return typeof value === 'number' ? value : null;
  }

  function getMonthlyAmountForSubscriptions() {
    const optionIds = ['option1', 'option2'];
    for (const optionId of optionIds) {
      const pricing = getOptionPricing(optionId);
      if (pricing && typeof pricing.monthly === 'number') {
        return pricing.monthly;
      }
    }
    return null;
  }

  function formatCurrency(amount, langOverride) {
    const langToUse = langOverride || state.lang || 'en';
    const locale = langToUse === 'es' ? 'es-MX' : 'en-US';
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
    const numericAmount = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
    return formatter.format(numericAmount);
  }

  function updateOptionPricingUI(optionId, itemRange) {
    if (!optionId) return;
    const priceNode = document.querySelector(`[data-price="${optionId}"]`);
    const button = document.querySelector(`[data-checkout="${optionId}"]`);
    const amount = getPricingValue(optionId, itemRange);
    if (typeof amount === 'number') {
      if (priceNode) {
        priceNode.textContent = formatCurrency(amount);
      }
      if (button) {
        button.disabled = false;
        button.classList.remove('disabled');
        button.setAttribute('data-selected-range', itemRange);
      }
    } else {
      if (priceNode) {
        priceNode.textContent = formatCurrency(0);
      }
      if (button) {
        button.disabled = true;
        button.classList.add('disabled');
        button.removeAttribute('data-selected-range');
      }
    }
  }

  function refreshSelectionDisplays() {
    const selects = document.querySelectorAll('[data-option-select]');
    selects.forEach((select) => {
      const optionId = select.getAttribute('data-option-select');
      updateOptionPricingUI(optionId, select.value);
    });
  }

  function updateSubscriptionUI() {
    const subscriptionButton = document.getElementById('subscriptionButton');
    const infoBox = document.getElementById('subscriptionBox');
    if (!subscriptionButton || !infoBox) {
      return;
    }

    const option3Note = infoBox.querySelector('[data-i18n="subscriptionOption3Note"]');

    const lastOption = localStorage.getItem('bbb-last-option');
    const monthly = lastOption ? getOptionPricing(lastOption)?.monthly : null;

    const description = infoBox.querySelector('[data-i18n="subscriptionDescription"]');

    if (!lastOption) {
      subscriptionButton.disabled = true;
      subscriptionButton.classList.add('disabled');
      if (option3Note) {
        option3Note.setAttribute('hidden', '');
      }
      if (description) {
        description.textContent = getTranslation('subscriptionDescription');
      }
      infoBox.setAttribute('aria-live', 'polite');
      return;
    }

    infoBox.removeAttribute('aria-live');

    if (typeof monthly === 'number') {
      subscriptionButton.disabled = false;
      subscriptionButton.classList.remove('disabled');
      if (option3Note) {
        option3Note.setAttribute('hidden', '');
      }
      if (description) {
        description.textContent = getTranslation('subscriptionDescription');
      }
    } else {
      subscriptionButton.disabled = true;
      subscriptionButton.classList.add('disabled');
      if (option3Note) {
        option3Note.setAttribute('hidden', '');
      }
      if (description) {
        description.textContent = getTranslation('subscriptionOption3Note');
      }
    }
  }

  function sanitizePricing(pricing) {
    const snapshot = {};
    Object.keys(FALLBACK_PRICING).forEach((optionId) => {
      const fallbackTiers = FALLBACK_PRICING[optionId];
      const providedTiers =
        pricing && typeof pricing[optionId] === 'object' && pricing[optionId] !== null
          ? pricing[optionId]
          : {};
      snapshot[optionId] = { ...fallbackTiers };
      Object.keys(fallbackTiers).forEach((tierKey) => {
        if (Object.prototype.hasOwnProperty.call(providedTiers, tierKey)) {
          const value = providedTiers[tierKey];
          if (value === null || typeof value === 'number') {
            snapshot[optionId][tierKey] = value;
          }
        }
      });
    });
    return snapshot;
  }
})();
