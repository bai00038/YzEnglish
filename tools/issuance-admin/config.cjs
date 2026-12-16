const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./backend.cjs');
function readEnv(file = path.join(root, '.env.local'), inherited = process.env) {
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if (/^['"]/.test(value)) {
      const quote = value[0], end = value.lastIndexOf(quote);
      value = end > 0 ? value.slice(1, end) : value;
    } else value = value.replace(/\s+#.*$/, '');
    env[match[1]] = value;
  }
  return { ...env, ...inherited };
}
module.exports = { readEnv };
