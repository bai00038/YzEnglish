const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app.cjs');
const { MemoryMembershipRepository } = require('../src/repository.cjs');
const { keyedHash } = require('../src/security.cjs');
const config = { allowedOrigins: [], sessionSecret:'s'.repeat(48), codePepper:'p'.repeat(48) };
const code = 'YZ-TEST-2026-STRONG';
const scene = 'HC-03-002';
const key = n => 'content/video-clips/'+scene+'/'+scene+'@'+n+'.mp4';
const sources = Array.from({length:13},(_,i)=>({
  sceneId: i>=11 ? 'ST-01-001' : scene, anchor_start:i, collectionId:i===10?'shop':'health',
  displayExample: i===10?'unique phrase':'other phrase'
}));
function setup() {
  const repository=new MemoryMembershipRepository({[keyedHash(config.codePepper,code)]:{type:'founder',expiresAt:null}});
  const objectSigner={
    async sign(key,ttl){return 'https://signed.test/'+key+'?ttl='+ttl},
    async readJson(key){
      if(key==='content/kit/catalogue.json')return {
        collections:[{id:'shop'},{id:'health'}],chunks:[],words:[],
        expressions:[{id:'test',kind:'expression',text:'example',occurrences:sources}]
      };
      const sceneId=key.split('/')[2];
      return sources.map((_,i)=>({sceneId,start:i,end:i+.9,text:'line',file:sceneId+'@'+i+'.mp4'}));
    },
  };
  const app=createApp({repository,objectSigner,config});
  return (body,cookie='',path='/v1/content/sign')=>app({body,method:'POST',path,headers:{cookie}});
}
test('server computes trial from catalogue, binds keys to anchors and rejects mixed unauthorized batches',async()=>{
  const send=setup();
  for(const body of [{exampleKeys:['test:10'],position:1,isFree:true},{objectKey:key(10)},{objectKeys:[key(0),key(10)]},{exampleKeys:['test:9','test:10']}])
    assert.equal((await send(body)).statusCode,401);
  for(const filters of [{q:'unique phrase'},{scene:'shop'}]){
    const result=await send({exampleKeys:['test:10'],filters});
    assert.equal(result.statusCode,200);
    assert.equal(JSON.parse(result.body).assets['test:10'].key,key(10));
  }
  const direct=await send({objectKey:key(9)});
  assert.equal(direct.statusCode,200);assert.match(JSON.parse(direct.body).url,/ttl=600$/);
  assert.equal((await send({exampleKeys:['test:0','test:9','test:11']},'','/v1/content/sign-batch')).statusCode,200);
  for(const id of ['SH-01-005','FD-01-001','ST-01-001'])
    assert.equal((await send({objectKey:'content/video-clips/'+id+'/'+id+'@15.42.mp4'})).statusCode,200);
});
test('member signs beyond trial; invalid prefixes, cross-scene paths and excessive batches fail',async()=>{
  const send=setup();
  const login=await send({code},'','/v1/membership/redeem');
  const cookie=login.headers['Set-Cookie'].map(v=>v.split(';')[0]).join('; ');
  const res=await send({exampleKeys:['test:9','test:10','test:11']},cookie);
  assert.equal(res.statusCode,200);assert.equal(Object.keys(JSON.parse(res.body).assets).length,3);
  for(const body of [{objectKey:key('../x')},{objectKey:key(0).replace('HC-03-002@','ST-01-001@')},{objectKey:key(0),sceneId:'FD-01-001'},{exampleKeys:['a','b','c','d']}])
    assert.equal((await send(body,cookie)).statusCode,400);
});
