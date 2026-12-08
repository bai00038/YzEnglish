/** Display the actual available count; missing data must not invent a total. */
export function catalogueCountLabel(total: number | undefined): string | undefined {
  if (total === undefined || !Number.isFinite(total) || total < 1) return undefined;
  const count = Math.floor(total);
  return String(count);
}

export function publishedSceneCount(scenes: readonly { externalId: string; status?: 'live' | 'coming' }[]): number {
  return new Set(scenes.filter(scene => (scene.status ?? 'live') === 'live').map(scene => scene.externalId)).size;
}

export function kitCatalogueCount(catalogue: { expressions: readonly { id: string }[]; chunks: readonly { id: string }[]; words: readonly { id: string }[] }): number {
  return new Set([...catalogue.expressions, ...catalogue.chunks, ...catalogue.words].map(entry => entry.id)).size;
}
