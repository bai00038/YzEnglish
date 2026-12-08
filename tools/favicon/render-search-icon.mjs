// Keep the approved vector mark and white outline on a square transparent canvas.
import fs from 'node:fs';
import sharp from '../../../01_Workflow/yzenglish-video-processor/node_modules/sharp/dist/index.mjs';
const original=fs.readFileSync('public/favicon.svg','utf8').replace(/<\?xml[^>]*\?>/,'');
const square=original.replace('viewBox="0 0 181.49 178.52"','width="192" height="192" viewBox="0 -1.485 181.49 181.49"').replace('<path class="st2"','<path stroke="#ffffff" stroke-width="1.5" paint-order="stroke fill" class="st2"');
await sharp(Buffer.from(square)).png().toFile('public/favicon-outlined-square.png');
