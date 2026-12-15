import { compileSearch } from './kit-search.ts';
import type { KitCatalogue, KitEntry, KitOccurrence } from './kit';
import { findKitTextRanges } from './kit-word-matches.ts';
import { feedVariants } from './kit-feed-variants.ts';
import { sortKitChunks } from './kit-v2.ts';
import { kitEntryForSense } from './scene-kit-matches.ts';

export const emptyFilters = { q: '', scene: '', need: '', level: '', side: '' };
export type Filters = typeof emptyFilters;
export type FeedRow = { entry: KitEntry; source: KitOccurrence; exampleKey: string; direct: boolean };
export function levelGroup(level: string) {
  if (/^beginner/i.test(level)) return '入门';
  if (/^intermediate/i.test(level)) return '进阶';
  return '';
}

export function searchSpan(text: string, query: string) {
  return compileSearch(query).span(text);
}

type Span = [number, number];

export function exampleHighlights(text: string, q: string, entry: Pick<KitEntry, 'id' | 'text' | 'variants'>): Span[] {
  const labels = [entry.text, ...(entry.variants ?? []), ...(feedVariants.get(entry.id) ?? [])];
  const forms = new Set<string>();
  for (const label of labels) {
    for (const part of label.split('/')) {
      const full = part.replace(/[()]/g, '').trim();
      const base = part.replace(/\([^)]*\)/g, '').trim();
      forms.add(full);
      forms.add(base);
      forms.add(base.replace(/^(a|an|the)\s+/i, ''));
    }
  }

  const candidates: Span[] = [];
  for (const form of forms) {
    const matcher = compileSearch(form);
    let offset = 0;
    while (offset < text.length) {
      const match = matcher.span(text.slice(offset));
      if (!match || match[1] <= 0) break;
      candidates.push([offset + match[0], offset + match[1]]);
      offset += match[1];
    }
  }
  // Keep the card matcher’s doubled-consonant forms, such as submit → submitted.
  for (const { start, end } of findKitTextRanges(text, entry.text)) candidates.push([start, end]);
  // Prefer a complete variant over a shorter overlapping keyword.
  const keyword = q && searchSpan(text, q);
  candidates.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  if (keyword) candidates.push(keyword);
  const selected: Span[] = [];
  for (const span of candidates) {
    if (!selected.some(([start, end]) => start < span[1] && end > span[0])) selected.push(span);
  }
  return selected.sort((a, b) => a[0] - b[0]);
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
  const { span, chinese, empty } = compileSearch(q);
  function eligibleSource(o: KitOccurrence) {
    return (
      (!scene || scene === o.collectionId || scene === o.sceneId) &&
      (!level || levels.get(o.sceneId) === level)
    );
  }
  // Resolve the headword before filtering. A filter that removes this entry
  // must not cause unrelated sentence matches to replace its examples.
  const direct = !empty && !chinese ? entries.filter((entry) => span(entry.text, true)) : [];
  const rows: (FeedRow & { rank: number })[] = [];
  for (const entry of direct.length ? direct : entries) {
    if ((need && entry.function !== need) || (side && entry.speakerSide !== side)) continue;
    const title = empty || chinese || direct.length ? undefined : span(entry.text);
    const rank = empty || chinese || direct.length ? 0 : title ? (title[0] === 0 ? 1 : 2) : 3;
    if (rank === 3 && entry.kind === 'word') continue;
    entry.occurrences.forEach((source, i) => {
      if (!eligibleSource(source)) return;
      if (chinese && !span(kitEntryForSense(entry, source).meaningZh)) return;
      if (rank === 3 && !span(source.displayExample || source.anchor_line || '')) return;
      rows.push({ entry, source, exampleKey: entry.id + ':' + i, direct: direct.length > 0, rank });
    });
  }
  return rows.sort(
    (a, b) => a.rank - b.rank || (a.rank === 1 ? a.entry.text.length - b.entry.text.length : 0),
  );
}
