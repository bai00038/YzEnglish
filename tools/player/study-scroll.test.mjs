import test from 'node:test';
import assert from 'node:assert/strict';
import { studyRevealDelta } from '../../src/app/hooks/study-scroll.ts';
const rect = (top, height) => ({top, height, bottom:top+height});
test('visible current cards need no scroll, including subpixel layout noise', () => {
  assert.equal(studyRevealDelta(rect(240, 420), 230, 760), 0);
  assert.equal(studyRevealDelta(rect(229.5, 530.8), 230, 760), 0);
});
test('covered cards use the minimum instant correction for video and bottom navigation', () => {
  assert.equal(studyRevealDelta(rect(180, 400), 230, 760), -50);
  assert.equal(studyRevealDelta(rect(400, 400), 230, 760), 40);
});
test('a tall sentence aligns once without alternating top and bottom corrections', () => {
  const card=rect(600,700); const delta=studyRevealDelta(card,230,760);
  assert.equal(delta,370);
  assert.equal(studyRevealDelta(rect(card.top-delta,700),230,760),0);
});
