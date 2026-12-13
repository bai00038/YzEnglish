import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {transformSync} from 'esbuild';
const m={exports:{}};
new Function('module','exports',transformSync(fs.readFileSync('src/lib/split-player/sentence-range.ts','utf8'),{loader:'ts',format:'cjs'}).code)(m,m.exports);
const {sentencePlaybackRange}=m.exports;
test('preserves the full remote end for short and closely spaced lines',()=>{
  for(const [start,end,previous] of [[7.27,7.66,6.81],[15.73,16.66,14.35],[7.76,8.64,7.5],[0,.05,0]]) {
    const result=sentencePlaybackRange({start,end},previous);
    assert.equal(result.end,end);
    assert.ok(result.start>=previous && result.start<=start);
  }
});

test('uses at most 50ms of pre-roll and never crosses the previous end',()=>{
  for (const [start,previous,expected] of [
    [.02,undefined,0], [7.27,6.81,7.22], [8.66,8.64,8.64],
    [2,2,2], [3,3.02,3.02]
  ]) {
    const result=sentencePlaybackRange({start,end:start+1},previous);
    assert.ok(Math.abs(result.start-expected)<1e-9);
    assert.equal(result.end,start+1);
  }
  assert.equal(sentencePlaybackRange({start:1,end:1.1},1.1),null);
});
