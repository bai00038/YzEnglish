// Keep test and live payments in separate namespaces, even in the same bucket.
const environments = {
  staging: { live: false, apiOrigin: 'https://api-staging.learnyzenglish.com', origin: 'https://staging.learnyzenglish.com', prefix: '_private/payments-staging', poolId: 'staging-code-pool-v1', integration: 'yz-membership-staging-v1', poolSize: 100 },
  production: { live: true, apiOrigin: 'https://api.learnyzenglish.com', origin: 'https://learnyzenglish.com', prefix: '_private/payments-production', poolId: 'production-code-pool-v1', integration: 'yz-membership-production-v1', poolSize: 10000 },
};
function paymentEnvironment(name = 'staging') {
  if (!Object.hasOwn(environments, name)) throw new Error('Invalid PAYMENTS_ENVIRONMENT');
  return { environment: name, ...environments[name] };
}
function paymentPrefix(prefix, environment = 'staging') {
  const policy = paymentEnvironment(environment);
  const value = String(prefix || policy.prefix).replace(/^\/+|\/+$/g, '');
  if (value !== policy.prefix && !value.startsWith(policy.prefix + '/')) throw new Error('Payment prefix must match PAYMENTS_ENVIRONMENT');
  if (value.split('/').some(part => !part || part === '.' || part === '..') || !/^[A-Za-z0-9_/-]+$/.test(value)) throw new Error('Invalid payment data prefix');
  return value;
}
module.exports = { paymentEnvironment, paymentPrefix };
