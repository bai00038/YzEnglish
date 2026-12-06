// Render the existing vector logo with more white space; do not redraw the mark.
import fs from 'node:fs';
import sharp from '../../../01_Workflow/yzenglish-video-processor/node_modules/sharp/dist/index.mjs';
const original = fs.readFileSync('../00_Brand/Logo/logo-无边框.svg', 'utf8').replace(/<\?xml[^>]*\?>/, '');
for (const [name, size, ratio] of [
  ['apple-touch-icon-compact.png', 180, .87],
  ['icon-192-compact.png', 192, .87],
  ['icon-512-compact.png', 512, .87],
  ['icon-512-maskable-compact.png', 512, .81],
]) {
  const inset = size * (1-ratio)/2;
  const svg = original.replace('<svg ', `<svg x="${inset}" y="${inset}" width="${size*ratio}" height="${size*ratio}" `);
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="white"/>${svg}</svg>`)).flatten({background:'#fff'}).png().toFile(`public/${name}`);
}
