// Staging can preview launch UI without changing the default for other builds.
// This affects presentation only; payment environment is configured by the API.
export const TEST_MODE = import.meta.env.VITE_TEST_MODE !== 'false';
