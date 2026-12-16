const plans = require('../config/payment-plans.json');
const { paymentEnvironment, paymentPrefix } = require('./payment-environment.cjs');

function loadPaymentConfig(env = process.env) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const policy = paymentEnvironment(env.PAYMENTS_ENVIRONMENT);
  const keyPattern = policy.live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/;
  if (!keyPattern.test(env.STRIPE_SECRET_KEY)) throw new Error('Stripe key mode must match PAYMENTS_ENVIRONMENT');
  if (!/^whsec_/.test(env.STRIPE_WEBHOOK_SECRET || '')) throw new Error('Stripe webhook secret is required');
  const origin = new URL(env.PAYMENTS_SITE_ORIGIN || policy.origin);
  const local = !policy.live && ['localhost', '127.0.0.1'].includes(origin.hostname) && ['http:', 'https:'].includes(origin.protocol);
  if ((origin.origin !== policy.origin && !local) || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') throw new Error('Payment origin must match PAYMENTS_ENVIRONMENT');
  const configured = plans.flatMap(plan => {
    const priceId = env[plan.priceEnv];
    // Non-CNY plans are optional until their env vars are set, so deploying
    // this code before the console step cannot take the whole API down.
    if (!priceId && plan.currency !== 'cny') return [];
    if (!/^price_[A-Za-z0-9]+$/.test(priceId || '')) throw new Error(`Missing payment price configuration: ${plan.priceEnv}`);
    const legacyPriceIds = String(env[plan.priceEnv.replace('STRIPE_PRICE_', 'STRIPE_LEGACY_PRICE_')] || '').split(',').map(s => s.trim()).filter(Boolean);
    if (legacyPriceIds.some(id => !/^price_[A-Za-z0-9]+$/.test(id))) throw new Error('Invalid legacy Stripe price');
    return [{ ...plan, priceId, legacyPriceIds }];
  });
  if (new Set(configured.map(p => p.priceId)).size !== configured.length) throw new Error('Payment plans must use distinct Stripe prices');
  const checkoutClosesAt = env.PAYMENTS_CHECKOUT_CLOSES_AT ? Date.parse(env.PAYMENTS_CHECKOUT_CLOSES_AT) : null;
  if (checkoutClosesAt !== null && !Number.isFinite(checkoutClosesAt)) throw new Error('Invalid checkout closing time');
  return { ...policy, checkoutClosesAt, checkoutEnabled: env.PAYMENTS_CHECKOUT_ENABLED === 'true' || (!policy.live && env.PAYMENTS_CHECKOUT_ENABLED !== 'false'), secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    siteOrigin: origin.origin, purchasePath: env.PAYMENTS_PURCHASE_PATH || '/membership',
    prefix: paymentPrefix(env.PAYMENTS_DATA_PREFIX, policy.environment), plans: configured };
}
module.exports = { loadPaymentConfig };
