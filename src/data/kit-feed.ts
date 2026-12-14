import type { KitCatalogue, KitEntry, KitOccurrence } from './kit';
import { sortKitChunks } from './kit-v2.ts';
import { kitEntryForSense } from './scene-kit-matches.ts';

export const emptyFilters = { q: '', scene: '', need: '', level: '', side: '' };
export type Filters = typeof emptyFilters;
export type FeedRow = { entry: KitEntry; sources: KitOccurrence[]; exampleKey?: string };
export function levelGroup(level: string) {
  if (/^beginner/i.test(level)) return '入门';
  if (/^intermediate/i.test(level)) return '进阶';
  return '';
}

const clean = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

// A single missing, extra, swapped or substituted letter in an English word.
function near(a: string, b: string) {
  if (a === b) return true;
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

export function searchSpan(text: string, query: string, fuzzy = false): [number, number] | undefined {
  const q = clean(query);
  if (!q) return;
  const start = clean(text).indexOf(q);
  if (start >= 0) {
    const chars = [...text.matchAll(/[\p{L}\p{N}]/gu)];
    const last = chars[start + q.length - 1];
    if (last) return [chars[start].index!, last.index! + last[0].length];
  }
  if (!fuzzy || !/^[a-z]{4,}$/.test(q)) return;
  const terms = query.toLowerCase().match(/[a-z]+/g) ?? [];
  const tokens = [...text.toLowerCase().matchAll(/[a-z]+/g)];
  for (let i = 0; terms.length && i + terms.length <= tokens.length; i++) {
    let mistakes = 0;
    if (
      terms.every(
        (term, j) => term === tokens[i + j][0] || (++mistakes === 1 && near(term, tokens[i + j][0])),
      )
    ) {
      const end = tokens[i + terms.length - 1];
      return [tokens[i].index!, end.index! + end[0].length];
    }
  }
}

export function orderedEntries(catalogue: KitCatalogue) {
  const order = new Map(catalogue.expressionFunctions?.map((item, i) => [item.id, i]));
  const rank = (entry: KitEntry) => order.get(entry.function ?? '') ?? order.size;
  return [
    ...[...catalogue.expressions].sort((a, b) => rank(a) - rank(b)),
    ...sortKitChunks(catalogue.chunks),
    ...catalogue.words,
  ];
}

export function filterFeed(entries: KitEntry[], levels: Map<string, string>, filters: Filters): FeedRow[] {
  const { scene, need, level, side, q } = filters;
  const query = clean(q);
  const chinese = /\p{Script=Han}/u.test(query);
  function eligibleSource(o: KitOccurrence) {
    return (
      (!scene || scene === o.collectionId || scene === o.sceneId) &&
      (!level || levels.get(o.sceneId) === level)
    );
  }
  // Resolve the headword before filtering. A filter that removes this entry
  // must not cause unrelated sentence matches to replace its examples.
  const direct = query && !chinese ? entries.filter((entry) => clean(entry.text) === query) : [];
  if (direct.length) {
    return direct.flatMap((entry) => {
      if ((need && entry.function !== need) || (side && entry.speakerSide !== side)) return [];
      return entry.occurrences.flatMap((source, i) => {
        if (!eligibleSource(source)) return [];
        return [{ entry, sources: [source], exampleKey: entry.id + ':' + i }];
      });
    });
  }
  // Keep English matches at word boundaries, while accepting omitted spaces and punctuation.
  const startsWord = (text: string) => {
    const tokens =
      text
        .normalize('NFKC')
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? [];
    return tokens.some((_, i) => tokens.slice(i).join('').startsWith(query));
  };
  function collect(fuzzy: boolean) {
    const rows: (FeedRow & { rank: number })[] = [];
    const matches = (text: string) =>
      fuzzy ? !clean(text).includes(query) && Boolean(searchSpan(text, q, true)) : startsWord(text);
    for (const entry of entries) {
      if ((need && entry.function !== need) || (side && entry.speakerSide !== side)) continue;
      const eligible = entry.occurrences.filter(eligibleSource);
      if (!eligible.length) continue;
      if (!query) {
        rows.push({ entry, sources: eligible, rank: 0 });
        continue;
      }
      if (chinese) {
        const sources = eligible.filter((o) => clean(kitEntryForSense(entry, o).meaningZh).includes(query));
        if (sources.length) rows.push({ entry, sources, rank: 0 });
        continue;
      }
      const title = clean(entry.text);
      const rank = title === query ? 0 : title.startsWith(query) ? 1 : matches(entry.text) ? 2 : 3;
      // A word is not a hit just because its example mentions the searched phrase.
      if (rank === 3 && entry.kind === 'word') continue;
      const hits: KitOccurrence[] = [],
        rest: KitOccurrence[] = [];
      for (const source of eligible) {
        (matches(source.displayExample || source.anchor_line || '') ? hits : rest).push(source);
      }
      if (rank < 3 || hits.length) rows.push({ entry, sources: [...hits, ...rest], rank });
    }
    return rows.sort(
      (a, b) => a.rank - b.rank || (a.rank === 1 ? a.entry.text.length - b.entry.text.length : 0),
    );
  }
  const exact = collect(false);
  return exact.length || !/^[a-z]{4,}$/.test(query) ? exact : collect(true);
}
