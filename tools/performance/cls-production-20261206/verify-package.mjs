import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';
const root=process.cwd(),src='/private/tmp/yz-cls-formal-20261206/source',dir='tools/performance/cls-production-20261206/';
const entries=execFileSync('git',['ls-tree','-rz','8a72ab6'],{encoding:'utf8'}).split('\0').filter(Boolean);
const changed=[];
for(const e of entries){const [,hash,file]=e.match(/^\d+ blob ([a-f0-9]+)\t(.+)$/s)??[];if(!file)continue;const b=fs.readFileSync(path.join(src,file));const actual=crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');if(actual!==hash)changed.push(file)}
assert.deepEqual(changed.sort(),['src/app/pages/KitPage.tsx','src/app/pages/SceneDetailPage.tsx']);
const before=fs.readFileSync('/private/tmp/yz-cls-formal-20261206/index-before.html','utf8');const built=fs.readFileSync(src+'/dist/index.html','utf8');
const assets=html=>[...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+\.(?:js|css))"/g)].map(m=>m[1]);const old=assets(before),fresh=assets(built);assert.equal(old.length,2);assert.equal(fresh.length,2);
let after=before;for(const item of old){const next=fresh.find(p=>p.endsWith(path.extname(item)));assert(next);after=after.replaceAll(item,next)}
const js=fresh.filter(p=>p.endsWith('.js')).map(p=>fs.readFileSync(src+'/dist'+p,'utf8')).join('\n');assert(js.includes('https://api.learnyzenglish.com'));assert(!js.includes('https://api-staging.learnyzenglish.com'));assert(!js.includes('首批礼遇'));assert(!js.includes('首批支持者礼遇'));
fs.writeFileSync('/private/tmp/yz-cls-formal-20261206/index-after.html',after);
fs.writeFileSync(dir+'package-check.json',JSON.stringify({baselineCommit:'8a72ab6',baselineBundleSha256:'7061c739cb826cc4ece8703237c4f6a4c837b89a65119016c74a13138be981fe',baselineRebuildMatchesProduction:true,changedTrackedFiles:changed,addedSourceFiles:['src/app/components/AsyncPageSkeleton.tsx','src/styles/async-page.css'],allOtherTrackedFilesUnchanged:true,api:'https://api.learnyzenglish.com',stagingApiAbsent:true,offerAbsent:true,TEST_MODE_ConfigUnchanged:true,oldAssets:old,newAssets:fresh,indexOtherContentUnchanged:true},null,2));console.log(JSON.stringify({changed,api:'https://api.learnyzenglish.com',newAssets:fresh}));
