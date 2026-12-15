interface Bounds { top: number; bottom: number; height: number }

// getBoundingClientRect and visualViewport.offsetTop share layout-viewport
// coordinates. A keyboard pan changes the safe area even without a resize.
export function dictationRevealDelta(input: Bounds, viewportTop: number, viewportHeight: number, headingTop?: number) {
  const top = viewportTop + 56;
  if (headingTop !== undefined) {
    // Leave room for the iOS input accessory bar. On short screens the
    // active blank takes priority over keeping the heading in view.
    const safeBottom = viewportTop + viewportHeight - 72;
    return Math.min(input.top - top, Math.max(headingTop - top, input.bottom - safeBottom));
  }
  const bottom = viewportTop + viewportHeight - 20;
  if (input.top >= top && input.bottom <= bottom) return 0;
  return (input.top + input.bottom - top - bottom) / 2;
}
