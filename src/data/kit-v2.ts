import type { KitCatalogue, KitEntry } from './kit';

export function kitSceneCount(entry: KitEntry): number {
  return new Set(entry.occurrences.map(source => source.sceneId)).size;
}
function byFrequency(a: KitEntry, b: KitEntry) {
  return kitSceneCount(b) - kitSceneCount(a) || (a.text?.length ?? 0) - (b.text?.length ?? 0) || a.id.localeCompare(b.id);
}
const chunkOrders = new WeakMap<KitEntry[], KitEntry[]>();
export function sortKitChunks(entries: KitEntry[]) {
  let sorted = chunkOrders.get(entries);
  if (!sorted) { sorted = [...entries].sort(byFrequency); chunkOrders.set(entries, sorted); }
  return sorted;
}

// Sort whole groups as blocks so frequency cannot split a related family.
// Rank fields break frequency/length ties within a block; they are never labels.
export function sortKitExpressions(entries: KitEntry[]) {
  return [true, false].flatMap(frame => {
    const blocks = new Map<string, KitEntry[]>();
    for (const entry of entries.filter(item => Boolean(item.isFrame) === frame)) {
      const family = frame && entry.frameFamily;
      const key = family ? `family:${family}` : entry.group ? `group:${entry.function}:${entry.group}` : `entry:${entry.id}`;
      const block = blocks.get(key) ?? [];
      block.push(entry); blocks.set(key, block);
    }
    const rank = (entry: KitEntry) => (frame && entry.frameFamily ? entry.frameFamilyRank : entry.groupRank) ?? Number.MAX_SAFE_INTEGER;
    return [...blocks.values()]
      .sort((a, b) => byFrequency([...a].sort(byFrequency)[0], [...b].sort(byFrequency)[0]))
      .flatMap(block => block.sort((a, b) => kitSceneCount(b) - kitSceneCount(a) || (a.text?.length ?? 0) - (b.text?.length ?? 0) || rank(a) - rank(b) || a.id.localeCompare(b.id)));
  });
}
export interface KitExpressionFilter { id: string; label: string; count: number }
const FUNCTION_LABEL_EN: Record<string, string> = {
  help: 'Asking for help', info: 'Asking for info', clarify: 'Checking understanding',
  explain: 'Explaining', request: 'Making requests', booking: 'Booking & rescheduling',
  gratitude: 'Polite phrases', decline: 'Saying no politely', complain: 'Complaining', social: 'Small talk',
};
export function kitExpressionFilters(catalogue: KitCatalogue, en = false): KitExpressionFilter[] {
  const entries = catalogue.expressions;
  return [
    { id: 'all', label: en ? 'All' : '全部', count: entries.length },
    { id: 'frames', label: en ? 'Core frames' : '核心框架', count: entries.filter(entry => entry.isFrame).length },
    ...(catalogue.expressionFunctions ?? []).map(item => ({ id: item.id, label: en ? (FUNCTION_LABEL_EN[item.id] ?? item.labelZh) : item.labelZh, count: entries.filter(entry => entry.function === item.id).length })).filter(item => item.count > 0),
    { id: 'other', label: en ? 'What they say' : '对方常说', count: entries.filter(entry => entry.speakerSide === 'other').length },
  ];
}
export function filterKitExpressions(entries: KitEntry[], filter: string) {
  if (filter === 'all') return entries;
  return sortKitExpressions(entries.filter(entry => filter === 'frames' ? entry.isFrame : filter === 'other' ? entry.speakerSide === 'other' : entry.function === filter));
}
