// Staging can preview launch UI without changing the default for other builds.
// This affects presentation only; payment environment is configured by the API.
export const TEST_MODE = import.meta.env.VITE_TEST_MODE !== 'false';

// Production sales open only after an explicit launch; staging keeps its preview.
export const PURCHASES_OPEN = import.meta.env.VITE_PURCHASES_OPEN === 'true'
  || (import.meta.env.MODE === 'staging' && import.meta.env.VITE_PURCHASES_OPEN !== 'false');
