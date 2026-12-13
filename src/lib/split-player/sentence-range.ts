// Shared by listening and dictation; authored timing data is never mutated.
export function sentencePlaybackRange(range: { start: number; end: number }, previousEnd?: number) {
  const start = Math.max(0, range.start - .05, previousEnd ?? 0);
  return range.end > start ? { start, end: range.end } : null;
}
