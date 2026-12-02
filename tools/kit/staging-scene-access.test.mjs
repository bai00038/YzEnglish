import test from 'node:test';
import assert from 'node:assert/strict';
import { stagingSceneAccess } from '../../src/data/staging-scene-access.ts';
const scene={externalId:'HC-06-005',status:'coming',video_url:'https://example.test/video.mp4',dataUrl:'https://example.test/scene.json',pdfUrl:'https://example.test/guide.pdf',isFreeExperience:false};
test('staging opens uploaded coming lessons without mutating shared data or membership access',()=>{
  const open=stagingSceneAccess(scene,'staging');
  assert.equal(open.status,'live');assert.equal(scene.status,'coming');
  assert.equal(open.isFreeExperience,false);assert.equal(open.pdfUrl,scene.pdfUrl);
});
test('production and development retain the original release statuses',()=>{
  for(const mode of ['production','development',''])assert.equal(stagingSceneAccess(scene,mode),scene);
});
test('missing video/data placeholders remain unavailable even on staging',()=>{
  for(const value of [{...scene,video_url:''},{...scene,dataUrl:undefined}])assert.equal(stagingSceneAccess(value,'staging'),value);
});
test('live lessons remain unchanged and the staging-only shopping PDF points at the existing filename',()=>{
  const live={...scene,status:'live'};assert.equal(stagingSceneAccess(live,'staging'),live);
  const shopping={...scene,externalId:'SH-01-004'};
  assert.match(stagingSceneAccess(shopping,'staging').pdfUrl,/Choosing%20a%20Gentle%20Makeup%20Remover.pdf$/);
  assert.equal(stagingSceneAccess(shopping,'production').pdfUrl,shopping.pdfUrl);
});
