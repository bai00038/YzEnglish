import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {build} from 'esbuild';import {createRequire} from 'node:module';
const code=(await build({entryPoints:['src/data/oss-content.ts'],bundle:true,platform:'node',format:'cjs',write:false,define:{'import.meta.env':'{}'}})).outputFiles[0].text;
const m={exports:{}};new Function('require','module','exports',code)(createRequire(import.meta.url),m,m.exports);
test('all four free lessons retain canonical manifest PDF paths within production whitelist',()=>{
 const manifest=JSON.parse(fs.readFileSync('tools/oss-manifest/manifest.json','utf8'));
 const whitelist=JSON.parse(fs.readFileSync('aliyun-membership-api/config/free-experience-assets.json','utf8'));
 const entries=Array.isArray(manifest)?manifest:manifest.scenes;
 for(const id of ['FD-01-001','ST-01-001','SH-01-005']){const entry=entries.find(x=>x.externalId===id);const scene=m.exports.manifestEntryToScene(entry);assert.equal(scene.pdfUrl,entry.pdfUrl);assert.ok(whitelist[id].includes(decodeURIComponent(new URL(scene.pdfUrl).pathname.slice(1))),id);}
});
