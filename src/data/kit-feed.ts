import type { KitCatalogue, KitEntry, KitOccurrence } from './kit';
import { sortKitChunks } from './kit-v2.ts';
import { kitEntryForSense } from './scene-kit-matches.ts';

export const emptyFilters = { q: '', scene: '', need: '', level: '', side: '' };
export type Filters = typeof emptyFilters;
export type FeedRow = { entry: KitEntry; sources: KitOccurrence[] };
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
  function collect(fuzzy: boolean) {
    const rows: (FeedRow & { rank: number })[] = [];
    for (const entry of entries) {
      if ((need && entry.function !== need) || (side && entry.speakerSide !== side)) continue;
      const title = clean(entry.text);
      const match = (s: string) => (fuzzy ? Boolean(searchSpan(s, q, true)) : clean(s).includes(query));
      const titleRank = !query || title === query ? 0 : match(entry.text) ? 1 : 3;
      let rank = titleRank;
      const sources = entry.occurrences.filter((o) => {
        if (scene && scene !== o.collectionId && scene !== o.sceneId) return false;
        if (level && levels.get(o.sceneId) !== level) return false;
        if (titleRank < 3) return true;
        if (match(kitEntryForSense(entry, o).meaningZh)) {
          rank = 2;
          return true;
        }
        return [o.displayExample, o.anchor_line, o.contextLine].some((s) => s && match(s));
      });
      if (sources.length) rows.push({ entry, sources, rank });
    }
    return rows.sort((a, b) => a.rank - b.rank);
  }
  const exact = collect(false);
  return exact.length || !/^[a-z]{4,}$/.test(query) ? exact : collect(true);
}
