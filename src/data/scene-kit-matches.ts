import type { KitCatalogue, KitEntry, KitOccurrence } from './kit';
import { findKitTextRanges } from './kit-word-matches.ts';

export type SceneKitMarkKind = 'word' | 'chunk';
export interface SceneKitMark { start: number; end: number; entry: KitEntry; occurrence: KitOccurrence; markKind: SceneKitMarkKind }
const lineKey = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, ' ').replace(/\s+/g, ' ').trim();

export function currentKitOccurrence(entry: KitEntry, text: string, sceneId: string, anchorStart?: number) {
  const sources = entry.occurrences.filter(source => source.sceneId === sceneId);
  // Exact authored text is strongest when several meanings share an anchor.
  return sources.find(source => lineKey(source.anchor_line ?? source.displayExample) === lineKey(text))
    ?? sources.find(source => typeof anchorStart === 'number' && source.anchor_start !== null && Math.abs(source.anchor_start - anchorStart) <= .15);
}
export function kitEntryForSense(entry: KitEntry, occurrence?: KitOccurrence): KitEntry {
  const index = occurrence?.sense;
  if (!entry.senses?.length || !Number.isInteger(index) || index! < 0 || index! >= entry.senses.length) return entry;
  const sense = entry.senses[index!];
  const base = index! > 0 ? { ...entry, note: undefined, explanation: undefined } : entry;
  return typeof sense === 'string' ? { ...base, meaningZh: sense } : { ...base, ...sense };
}
function currentSource(text: string, sceneId: string, anchorStart?: number): KitOccurrence {
  return { sceneId, titleZh: '', collectionId: '', collectionOrder: 0, slug: null, videoUrl: null, dataUrl: null, isFreeExperience: false, anchor_line: text, anchor_start: anchorStart ?? null, displayExample: text };
}
export function findSceneKitMarks(text: string, sceneId: string, anchorStart: number | undefined, catalogue: KitCatalogue | null): SceneKitMark[] {
  const words: SceneKitMark[] = [];
  const phrases: SceneKitMark[] = [];
  for (const entry of catalogue?.words ?? []) {
    const occurrence = currentKitOccurrence(entry, text, sceneId, anchorStart) ?? currentSource(text, sceneId, anchorStart);
    for (const range of findKitTextRanges(text, entry.text)) words.push({...range,entry:kitEntryForSense(entry,occurrence),occurrence,markKind:'word'});
  }
  // Chunks are lesson-scoped: the lesson must be registered in occurrences.
  // Once registered, match their actual text anywhere in that lesson; use the
  // current line's occurrence when available, rather than another line's anchor.
  for (const entry of catalogue?.chunks ?? []) {
    if (!entry.occurrences.some(source => source.sceneId === sceneId)) continue;
    const occurrence = currentKitOccurrence(entry, text, sceneId, anchorStart) ?? currentSource(text, sceneId, anchorStart);
    for (const range of findKitTextRanges(text, entry.text)) phrases.push({ ...range, entry, occurrence, markKind: 'chunk' });
  }
  // Chunks own their complete range. Remove every overlapping
  // word candidate before resolving word/word overlaps, preserving outside words.
  const outer: SceneKitMark[] = [];
  phrases.sort((a,b)=>(b.end-b.start)-(a.end-a.start) || a.start-b.start);
  for (const mark of phrases) if (!outer.some(other=>mark.start<other.end&&mark.end>other.start)) outer.push(mark);
  const selectedWords: SceneKitMark[] = [];
  words.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.start-b.start);
  for(const mark of words) {
    if (outer.some(phrase => mark.start < phrase.end && mark.end > phrase.start)) continue;
    if (!selectedWords.some(other => mark.start < other.end && mark.end > other.start)) selectedWords.push(mark);
  }
  return [...outer, ...selectedWords].sort((a,b)=>a.start-b.start);
}
