interface ReleaseCandidate {
  externalId: string;
  status?: 'live' | 'coming';
  video_url?: string;
  dataUrl?: string;
  pdfUrl?: string;
}

// Staging previews uploaded lessons without publishing the shared manifest.
// Placeholder-only lessons and production release/membership rules stay intact.
export function stagingSceneAccess<T extends ReleaseCandidate>(scene: T, mode: string): T {
  if (mode !== 'staging' || scene.status !== 'coming' || !scene.video_url || !scene.dataUrl) return scene;
  return {
    ...scene,
    status: 'live',
    ...(scene.externalId === 'SH-01-004' ? {
      pdfUrl: 'https://go.learnyzenglish.com/content/SH-01-004/SH-01-004-Choosing%20a%20Gentle%20Makeup%20Remover.pdf',
    } : {}),
  };
}
