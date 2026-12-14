import test from 'node:test';
import assert from 'node:assert/strict';
import { indexVideoClips, loadVideoExample, createVideoBuffer } from '../../src/data/kit-video.ts';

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
test('missing anchors do not request indexes and concurrent requests share one scene fetch', async t => {
  const fetch = t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify([row(0,1),row(2,3)])));
  assert.equal(await loadVideoExample({sceneId,anchor_start:null}),null);
  assert.equal(fetch.mock.callCount(),0);
  const results = await Promise.all([0,2,6].map(anchor_start=>loadVideoExample({sceneId,anchor_start})));
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(results[0]?.text,'Example 0');
  assert.match(results[1].url,/CA-01-001@2\.mp4$/);
  assert.equal(results[2],null);
});
test('HTTP, network and malformed index failures leave the audio path available', async t => {
  const fetch = t.mock.method(globalThis,'fetch',async()=>new Response('',{status:404}));
  assert.equal(await loadVideoExample({sceneId:'missing',anchor_start:1}),null);
  fetch.mock.mockImplementation(async()=>{throw new Error('offline')});
  assert.equal(await loadVideoExample({sceneId:'offline',anchor_start:1}),null);
  fetch.mock.mockImplementation(async()=>new Response('invalid'));
  assert.equal(await loadVideoExample({sceneId:'broken',anchor_start:1}),null);
});

test('playing warms only the next source and next card, reuses downloads and drops stale slots', async t => {
  const sceneId='TEST-02';
  const entries=[0,2,4,6].map(start=>({...row(start,start+1),sceneId,file:sceneId+'@'+start+'.mp4'}));
  const [current,second,next,third]=entries.map(e=>({sceneId,anchor_start:e.start}));
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,{signal})=>{
    if(url.endsWith('.json')) return new Response(JSON.stringify(entries));
    requests.push({url,signal});
    return new Response('video');
  });
  const buffer=createVideoBuffer();
  const first=await buffer.load(current);
  assert.equal(requests.length,0);
  await buffer.preload(first.url,second,next);
  assert.equal(requests.length,2);
  const loaded=await buffer.load(second);
  assert.equal(await loaded.blob.text(),'video');
  await buffer.preload(loaded.url,third,next);
  assert.equal(requests.length,3);
  assert.ok(requests[0].signal.aborted);
  assert.ok(!requests[1].signal.aborted);
  await buffer.preload(loaded.url,third,undefined);
  assert.ok(requests[1].signal.aborted);
  assert.equal(requests.length,3);
  buffer.clear();
  assert.ok(requests.every(item=>item.signal.aborted));
});
test('same video is fetched once and disposed buffers never start new downloads', async t=>{
  const sceneId='TEST-03';
  const fetch=t.mock.method(globalThis,'fetch',async url=>url.endsWith('.json')
    ? new Response(JSON.stringify([{...row(1,3),sceneId,file:sceneId+'@1.mp4'}]))
    : new Response('video'));
  const buffer=createVideoBuffer();
  const next={sceneId,anchor_start:1};
  const task=buffer.preload('current',next);
  buffer.clear();
  await task;
  assert.equal(fetch.mock.callCount(),1);
  await buffer.preload('current',next,{sceneId,anchor_start:2});
  assert.equal(fetch.mock.callCount(),2);
  buffer.clear();
});
