export const FEED_TRIAL_LIMIT = 10;
export const freeClipScene = (sceneId: string) =>
  ['SH-01-005', 'ST-01-001', 'FD-01-001'].includes(sceneId);

export function canPlayFeedRow(index: number, sceneId: string, member: boolean) {
  return member || freeClipScene(sceneId) || (index >= 0 && index < FEED_TRIAL_LIMIT);
}
