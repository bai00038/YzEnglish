// Return the smallest correction. Oversized cards align only their top;
// repeatedly trying to reveal their bottom would fight the top constraint.
export function studyRevealDelta(rect: { top: number; bottom: number; height: number }, safeTop: number, safeBottom: number) {
  if (rect.top < safeTop - 1) return rect.top - safeTop;
  if (rect.height > safeBottom - safeTop) return rect.top > safeTop + 1 ? rect.top - safeTop : 0;
  if (rect.bottom > safeBottom + 1) return rect.bottom - safeBottom;
  return 0;
}
