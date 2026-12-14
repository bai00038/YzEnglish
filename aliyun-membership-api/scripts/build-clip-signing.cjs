// Bundle the same search, order and trial policy used by the web app into the FC staging directory.
const path = require('node:path');
const dest = process.argv[2];
if (!dest || path.resolve(dest) === path.resolve(__dirname, '../src')) throw Error('Pass a separate package src directory');
require('esbuild').buildSync({
  entryPoints: [path.resolve(__dirname, '../src/clip-signing.cjs')],
  outfile: path.resolve(dest, 'clip-signing.cjs'),
  bundle: true, platform: 'node', target: 'node22', external: ['./http.cjs'],
});
