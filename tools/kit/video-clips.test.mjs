import test from 'node:test';
import assert from 'node:assert/strict';
import { indexVideoClips } from '../../src/data/kit-clip-index.ts';
import { ClipAccessDenied, createVideoBuffer } from '../../src/data/kit-video.ts';
import { canPlayFeedRow } from '../../src/data/kit-trial.ts';

const sceneId = 'CA-01-001';
const row = (start, end, name = start) => ({
  sceneId, start, end, file: sceneId + '@' + name + '.mp4', text: 'Example ' + start,
});

test('exact filenames win over intervals, including decimal padding', () => {
  const exact = row(2, 3, '2.00');
  const find = indexVideoClips(sceneId, [row(0, 2.4), exact]);
  assert.equal(find(2), exact);
});
test('containing range wins over nearest, end is exclusive, nearest includes 250ms', () => {
  const first = row(0, 2), second = row(2.1, 3);
  const find = indexVideoClips(sceneId, [first, second, row(5, 6)]);
  assert.equal(find(1.99), first);
  assert.equal(find(2), second);
  assert.equal(find(3), undefined);
  assert.equal(find(4.75)?.start, 5);
  assert.equal(find(4.749), undefined);
  assert.equal(indexVideoClips(sceneId,[row(1,1.1),row(1.24,2)])(1.2)?.start,1.24);
});
test('invalid or cross-scene files and missing indexes fall back', () => {
  for(const data of [null,{},[null],[{...row(0,1),sceneId:'other'}],[row(1,0)],[{...row(0,1),file:'../private.mp4'}]]) {
    assert.equal(indexVideoClips(sceneId,data)(0), undefined);
  }
});
function fixture(t, status = 200) {
  const rows = [0, 1, 2, 3].map(i => ({ exampleKey: 'card:' + i, source: {sceneId, anchor_start:i} }));
  const batches = [], requests = [];
  const buffer = createVideoBuffer({rows, api:'https://api.test',filters:{q:'card'}});
  t.mock.method(globalThis, 'fetch', async (url,init) => {
    if (url.endsWith('/sign')) {
      const {exampleKeys, filters} = JSON.parse(init.body);
      assert.equal(filters.q,'card');
      batches.push(exampleKeys);
      const assets = Object.fromEntries(exampleKeys.map(id=>[id,{key:id,text:id,url:'https://signed.test/'+id+'?sig='+batches.length}]));
      return Response.json({assets, expiresAt:new Date(Date.now()+600000).toISOString()},{status});
    }
    requests.push({url,signal:init.signal});
    return new Response('video');
  });
  return {buffer, batches, requests, sources:rows.map(row=>row.source)};
}

test('only the current example and two neighbours are signed, preload is reused and stale slots expire',async t=>{
  const {buffer,batches,requests,sources:[first,next,card,last]}=fixture(t);
  assert.equal(await buffer.load({sceneId,anchor_start:null}),null);
  const current=await buffer.load(first,next,card);
  assert.deepEqual(batches,[['card:0','card:1','card:2']]);
  assert.equal(requests.length,1);
  await buffer.preload(current.url,next,card);
  assert.equal(requests.length,3);
  const loaded=await buffer.load(next,card,last);
  assert.equal(await loaded.blob.text(),'video');
  assert.equal(requests.length,3);
  assert.deepEqual(batches[1],['card:3']);
  assert.ok(requests[0].signal.aborted);
  const future=Date.now()+550000;
  t.mock.method(Date,'now',()=>future);
  await buffer.load(card,last);
  assert.deepEqual(batches[2],['card:2','card:3']);
  buffer.clear();
  assert.ok(requests.every(r=>r.signal.aborted));
});

test('denied requests cannot fall through to audio and missing clips do not fetch public media',async t=>{
  const {buffer,sources,requests}=fixture(t,401);
  await assert.rejects(buffer.load(sources[0]), ClipAccessDenied);
  globalThis.fetch.mock.mockImplementation(async()=>Response.json({assets:{'card:0':null}}));
  assert.equal(await buffer.load(sources[0]),null);
  globalThis.fetch.mock.mockImplementation(async()=>{throw Error('offline')});
  assert.equal(await buffer.load(sources[1]),null);
  assert.equal(requests.length,0);
});

test('two examples mapped to one file share a download; expired URLs are retried once',async t=>{
  const {buffer,sources:[a,b]}=fixture(t);
  let signs=0, downloads=0;
  globalThis.fetch.mock.mockImplementation(async(url,init)=>{
    if(url.endsWith('/sign')){
      signs++;
      return Response.json({assets:Object.fromEntries(JSON.parse(init.body).exampleKeys.map(id=>[id,{key:'same',text:'test',url:'signed'+signs}])),expiresAt:new Date(Date.now()+600000).toISOString()});
    }
    downloads++;
    return new Response('video',{status:url==='signed1'?403:200});
  });
  const clip=await buffer.load(a,b);
  await buffer.preload(clip.url,b);
  assert.equal(signs,2);assert.equal(downloads,2);
  buffer.clear();
  await buffer.preload(clip.url,b);assert.equal(downloads,2);
});

test('trial uses result positions and exactly three unlimited scenes',()=>{
  assert.ok(canPlayFeedRow(9,sceneId,false));
  assert.equal(canPlayFeedRow(10,sceneId,false),false);
  assert.ok(canPlayFeedRow(100,sceneId,true));
  for(const id of ['SH-01-005','ST-01-001','FD-01-001'])assert.ok(canPlayFeedRow(100,id,false));
  assert.equal(canPlayFeedRow(10,'NCP-001',false),false);
});
