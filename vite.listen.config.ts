import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';
import config from './vite.config';

// Isolated production entry: deploy listen.html as the OSS object "listen";
// publish its versioned assets separately, without replacing the site's index.html.
export default mergeConfig(config, {
  build: { rollupOptions: { input: fileURLToPath(new URL('./listen.html', import.meta.url)) } },
});
