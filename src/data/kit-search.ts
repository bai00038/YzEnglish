import type { KitEntry } from './kit';

const groups = [
  'scarf scarves',
  'life lives',
  'knife knives',
  'shelf shelves',
  'leaf leaves',
  'wife wives',
  'tooth teeth',
  'foot feet',
  'child children',
  'person people',
  'man men',
  'woman women',
  'mouse mice',
  'be am is are was were been being',
  'have has had',
  'do does did done',
  'go goes went gone',
  'get got gotten',
  'take took taken',
  'give gave given',
  'bring brought',
  'feel felt',
  'bite bit bitten',
  'make made',
  'say said',
  'pay paid',
  'buy bought',
  'sell sold',
  'come came',
  'run ran',
  'see saw seen',
  'tell told',
  'think thought',
  'know knew known',
  'find found',
  'leave left',
  'send sent',
  'keep kept',
  'speak spoke spoken',
  'eat ate eaten',
  'drink drank drunk',
  'drive drove driven',
  'ride rode ridden',
  'write wrote written',
  'meet met',
  'wear wore worn',
  'lose lost',
  'break broke broken',
  'hear heard',
  'choose chose chosen',
  'sit sat',
  'stand stood',
  'fall fell fallen',
  'hold held',
  'teach taught',
  'catch caught',
  'understand understood',
  'forget forgot forgotten',
  'sleep slept',
  'fly flew flown',
];
const irregular = new Map<string, string[]>();
for (const group of groups) {
  const words = group.split(' ');
  for (const word of words) irregular.set(word, words);
}

function forms(word: string) {
  const family = irregular.get(word);
  const base = family?.[0] ?? word;
  const values = new Set(family ?? [word]);
  if (!/^[a-z]{2,}$/.test(base)) return values;
  const y = /[^aeiou]y$/.test(base);
  values.add(y ? base.slice(0, -1) + 'ies' : base + (/(?:s|x|z|ch|sh)$/.test(base) ? 'es' : 's'));
  const double =
    /^[^aeiou]*[aeiou][bcdfghjklmnpqrstvwz]$/.test(base) || /^(prefer|refer|admit|begin|forget)$/.test(base);
  const stem = double ? base + base.at(-1) : base.replace(/(?<![ey])e$/, '');
  values.add((base.endsWith('ie') ? base.slice(0, -2) + 'y' : stem) + 'ing');
  if (!family) values.add(y ? base.slice(0, -1) + 'ied' : base.endsWith('e') ? base + 'd' : stem + 'ed');
  return values;
}

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'");
const tokens = (s: string) => [...normalize(s).matchAll(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)];
const zh = /\p{Script=Han}/u;
const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
type Span = [number, number];

// Treat this compound noun and its separable verb as one lookup, without
// removing word boundaries for other searches.
const pickup = /^(?:pickups?|pick(?:s|ed|ing)? up)$/;
const pickupPhrase = /(?<![\p{L}\p{N}])(?:pickups?|pick(?:s|ed|ing)?(?:\s+(?:it|me|him|her|us|you|them))?[\s-]+up)(?![\p{L}\p{N}])/u;

export function compileSearch(query: string) {
  const q = normalize(query).trim();
  const chinese = zh.test(q);
  const terms = tokens(q).map((m) => m[0]);
  const accepted = terms.map(forms);
  const matchPickup = pickup.test(terms.join(' '));
  function span(text: string, whole = false): Span | undefined {
    if (!terms.length) return;
    if (chinese) {
      const s = normalize(text);
      if (!s.includes(q)) return;
      const boundaries = segmenter
        ? new Set([...segmenter.segment(s)].map((m) => m.index).concat(s.length))
        : new Set([0, s.length]);
      for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + 1))
        if (boundaries.has(i) && boundaries.has(i + q.length)) return [i, i + q.length];
      return;
    }
    if (matchPickup) {
      if (whole && !pickup.test(tokens(text).map(m => m[0]).join(' '))) return;
      const hit = pickupPhrase.exec(normalize(text));
      if (hit) return [hit.index, hit.index + hit[0].length];
      return;
    }
    const words = tokens(text);
    if (whole && words.length !== terms.length) return;
    for (let i = 0; i <= words.length - terms.length; i++) {
      if (
        !accepted.every((set, j) => {
          const token = words[i + j][0];
          return set.has(token) || (token.length < terms[j].length && forms(token).has(terms[j]));
        })
      )
        continue;
      const last = words[i + terms.length - 1];
      return [words[i].index!, last.index! + last[0].length];
    }
  }
  return { span, chinese, empty: !q };
}

// Spelling distance is only used in the separate zero-results panel.
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return Infinity;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const prev = row;
    row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1])));
    if (Math.min(...row) > 2) return Infinity;
  }
  return row[b.length];
}

export function suggestEntries(entries: KitEntry[], query: string) {
  const q = normalize(query).trim();
  const chinese = zh.test(q);
  if (!q || q.length > 80 || !tokens(q).length) return [];
  const scores = new Map<string, number>();
  for (const entry of entries) {
    const candidates = chinese ? entry.meaningZh.split(/[、，；（）]/) : [entry.text];
    if (!chinese && q.length >= 4 && !q.includes(' ')) {
      for (const token of tokens(entry.text)) {
        if (token[0].slice(0, 2) === q.slice(0, 2) && distance(q, token[0]) === 1)
          scores.set(entry.text, 1.5);
      }
    }
    for (const value of candidates) {
      const s = normalize(value).trim();
      if (!s || s === q || ![...q].some((c) => /[\p{L}\p{N}]/u.test(c) && s.includes(c))) continue;
      const score = distance(q, s);
      if (score <= (q.length >= 6 ? 2 : 1))
        scores.set(entry.text, Math.min(scores.get(entry.text) ?? Infinity, score));
    }
  }
  return [...scores]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3)
    .map(([text]) => text);
}
