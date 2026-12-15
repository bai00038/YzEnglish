import { suggestEntries } from '../../src/data/kit-search.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exampleHighlights,
  emptyFilters,
  filterFeed,
  levelGroup,
  orderedEntries,
  searchSpan,
} from '../../src/data/kit-feed.ts';
import { canAccessKitEntry } from '../../src/data/kit-access.ts';

const levels = new Map([
  ['HC', '入门'],
  ['SH', '进阶'],
]);
const medical = { sceneId: 'HC', collectionId: 'health', displayExample: 'May I see your health card?' };
const shop = { sceneId: 'SH', collectionId: 'shop', displayExample: 'Here is my loyalty card.' };
const request = {
  id: 'ask',
  kind: 'expression',
  text: 'May I see...?',
  meaningZh: '能看一下吗',
  occurrences: [medical, shop],
  function: 'request',
  speakerSide: 'other',
};
const card = { id: 'card', kind: 'chunk', text: 'health card', meaningZh: '医疗卡', occurrences: [medical] };
const help = {
  ...request,
  id: 'help',
  meaningZh: '让我',
  text: 'Let me...',
  function: 'help',
  speakerSide: 'self',
  occurrences: [shop],
};
const catalogue = {
  expressions: [request, help],
  chunks: [card],
  words: [],
  expressionFunctions: [{ id: 'help' }, { id: 'request' }],
};
const feed = orderedEntries(catalogue);
const get = (filters) => filterFeed(feed, levels, { ...emptyFilters, ...filters });

test('drawer order is stable and unclassified entries remain available', () => {
  assert.deepEqual(
    get({}).map((r) => r.entry.id),
    ['help', 'ask', 'ask', 'card'],
  );
  assert.deepEqual(
    get({ side: 'other' }).map((r) => r.entry.id),
    ['ask', 'ask'],
  );
  assert.deepEqual(['Beginner', 'Beginner+', 'Intermediate', 'Intermediate+'].map(levelGroup), [
    '入门',
    '入门',
    '进阶',
    '进阶',
  ]);
});
test('queries rank titles first, exclude English typos, punctuation, translations and examples', () => {
  for (const q of ['helath card', 'healt card', 'healthh card', 'heolth card']) {
    assert.deepEqual(
      get({ q }).map((r) => r.entry.id),
      [],
    );
  }
  assert.equal(get({ q: '医疗' })[0].entry, card);
  assert.deepEqual(
    get({ q: 'may i see your' }).map((r) => [r.entry.id, r.source]),
    [
      ['ask', medical],
      ['card', medical],
    ],
  );
  assert.deepEqual(searchSpan('A Health-Card!', 'health card'), [2, 13]);
});
test('all constraints must hold on the same occurrence; count matched examples', () => {
  const filters = { scene: 'health', need: 'request', side: 'other', level: '入门' };
  assert.deepEqual(
    get(filters).map((r) => r.source),
    [medical],
  );
  assert.equal(get({ ...filters, level: '进阶' }).length, 0);
  assert.equal(get({ ...filters, q: 'loyalty' }).length, 0);
  assert.equal(get({ scene: 'HC', side: 'self' }).length, 0);
  assert.equal(get({ q: '能看一下' }).length, 2);
});
test('a search hit outside the original trial stays locked and the member can play it', () => {
  const c = {
    ...catalogue,
    expressions: [...Array.from({ length: 10 }, (_, i) => ({ ...help, id: String(i) })), request],
  };
  const hit = filterFeed(orderedEntries(c), levels, { ...emptyFilters, q: '能看一下' })[0].entry;
  assert.equal(canAccessKitEntry(c, hit, false), false);
  assert.equal(canAccessKitEntry(c, hit, true), true);
  assert.equal(canAccessKitEntry(c, c.expressions[9], false), true);
});

test('English results exclude context, gloss and incidental word hits; rank title prefixes before sentences', () => {
  const cover = { ...card, kind: 'word', text: 'cover', id: 'cover', meaningZh: '承担' };
  const weak = {
    ...help,
    meaningZh: 'health card',
    occurrences: [{ ...shop, contextLine: medical.displayExample }],
  };
  const prefix = { ...card, id: 'prefix', text: 'Health cards for children' };
  const reversed = { ...request, occurrences: [shop, medical] };
  const rows = filterFeed([weak, cover, reversed, prefix, card], levels, {
    ...emptyFilters,
    q: 'health',
  });
  assert.deepEqual(
    rows.map((r) => r.entry.id),
    ['card', 'prefix', 'ask'],
  );
  assert.deepEqual(rows[2].source, medical);
  assert.deepEqual(
    filterFeed([cover], levels, { ...emptyFilters, q: 'cover' }).map((r) => r.entry.id),
    ['cover'],
  );
  assert.equal(filterFeed([cover], levels, { ...emptyFilters, q: 'over' }).length, 0);
});

test('an exact English entry yields its examples alone, keeping unique keys and the parent access rule', () => {
  const other = {
    ...medical,
    sceneId: 'SH',
    collectionId: 'shop',
    displayExample: 'Bring your health cards.',
  };
  const entry = { ...card, occurrences: [medical, other] };
  const entries = [request, entry, { ...card, id: 'long', text: 'health card number' }];
  for (const q of ['health card', 'HEALTH-Card', 'health cards']) {
    const rows = filterFeed(entries, levels, { ...emptyFilters, q });
    assert.deepEqual(
      rows.map((r) => r.source),
      [medical, other],
    );
    assert.ok(rows.every((r) => r.entry === entry && r.exampleKey));
    assert.equal(new Set(rows.map((r) => r.exampleKey)).size, 2);
  }
  assert.equal(filterFeed(entries, levels, { ...emptyFilters, q: 'health card', level: '进阶' }).length, 1);
  assert.equal(filterFeed(entries, levels, { ...emptyFilters, q: 'health card', need: 'request' }).length, 0);
});

test('highlight the actual entry and preserve unrelated search keywords', () => {
  for (const [text, query, expression, expected] of [
    ['Could I return it?', '', 'Could I...?', 'Could I'],
    ['Could I return it?', 'return', 'Could I...?', 'Could I|return'],
    ['Could you confirm?', '', 'Could you (please)...?', 'Could you'],
    ['Could you please confirm?', '', 'Could you (please)...?', 'Could you please'],
    [
      'Excuse me — would you mind swapping seats so we can sit together?',
      '',
      'Would you mind swapping seats?',
      'would you mind swapping seats',
    ],
    ['Please don’t wait.', '请', 'Please don’t...', 'Please don’t'],
  ])
    assert.equal(exampleHighlights(text, query, {id:'test',text:expression}).map(r=>text.slice(...r)).join('|'), expected);
});

test('feed highlights all forms of the current entry, preserving sentence spelling and boundaries', () => {
  const entry = { id: 'expression-thank-you-for', text: 'Thank you for...' };
  const line = 'Hi! Thanks for coming. Thank you for calling. THANKS FOR everything!';
  for (const q of ['', 'Thank you for', 'thanks', '感谢']) {
    assert.deepEqual(exampleHighlights(line, q, entry).map(r => line.slice(...r)),
      ['Thanks for', 'Thank you for', 'THANKS FOR']);
  }
  assert.deepEqual(exampleHighlights('Thanks forever', '', entry), []);
  assert.deepEqual(exampleHighlights('Thanks for coming', '', { id: 'other', text: 'Good day' }), []);
  assert.deepEqual(exampleHighlights('Have a good day!', '', {id:'expression-have-a-great-day',text:'Have a great day!'}), [[0,15]]);
  assert.deepEqual(exampleHighlights('Much appreciated!', '', {...entry,variants:['Much appreciated']}), [[0,16]]);
  assert.deepEqual(exampleHighlights('Can I have one?', '', {id:'order',text:'Can I get...? / Can I have...?'}), [[0,10]]);
});

test('complete tokens, regular and irregular forms match in either direction', () => {
  for (const [base, variant] of [
    ['bike', 'bikes'],
    ['bike', 'biking'],
    ['scarf', 'scarves'],
    ['try', 'tried'],
    ['stop', 'stopped'],
    ['go', 'went'],
    ['take', 'taken'],
    ['health card', 'health cards'],
  ]) {
    assert.deepEqual(searchSpan('My ' + variant + '!', base), [3, 3 + variant.length]);
    assert.deepEqual(searchSpan(base, variant), [0, base.length]);
  }
  for (const [text, q] of [
    ['bite', 'bike'],
    ['biker', 'bike'],
    ['motorbike', 'bike'],
    ['scare', 'scarf'],
    ['scar', 'scarf'],
    ['health card', 'health car'],
    ['health card', 'healthcard'],
    ['健康卡', '康卡'],
    ['医疗卡', '医'],
    ['健康、卡', '健康卡'],
  ])
    assert.equal(searchSpan(text, q), undefined);
  assert.deepEqual(searchSpan('有医疗卡吗', '医疗卡'), [1, 4]);
});

test('near spellings are recommendations only and never enter the playlist', () => {
  const entries = ['scare', 'bite down', 'motorbike', 'biker', 'health card'].map((text) => ({
    ...card,
    text,
  }));
  for (const [q, expected] of [
    ['scarf', 'scare'],
    ['bike', 'bite down'],
    ['helath card', 'health card'],
  ]) {
    assert.deepEqual(filterFeed(entries, levels, { ...emptyFilters, q }), []);
    assert.ok(suggestEntries(entries, q).includes(expected));
  }
  assert.deepEqual(suggestEntries(entries, 'zzzzzzzz'), []);
});

test('pickup and pick up share exact results and highlight separable verb examples', () => {
  const entries = ['pick up', 'pickup', 'pickup or delivery', 'pick up a prescription'].map(text => ({
    ...card, id: text, text,
  }));
  for (const q of ['pickup', 'pick up', 'pick-up', 'pickups', 'picking up']) {
    const rows = filterFeed(entries, levels, { ...emptyFilters, q });
    assert.deepEqual(rows.map(r => r.entry.text), ['pick up', 'pickup']);
    for (const phrase of ['pick it up', 'pick him up', 'picking up', 'pickup', 'pick-up']) {
      const sentence = 'Try ' + phrase + '.';
      assert.equal(sentence.slice(...searchSpan(sentence, q)), phrase);
    }
    assert.equal(searchSpan('pick upper or pickupsomething', q), undefined);
  }
});
