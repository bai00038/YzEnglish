import type { Scene } from './types';
import { MembershipApiError, requestProtectedAssetUrls } from './membership';

// Both release modes opt in explicitly; failures retain the existing single signer.
export const BATCH_SIGNING_ENABLED = import.meta.env.VITE_BATCH_SIGNING === 'true';
type AssetResults = Record<string, { url?: string; error?: string }>;

export function requestSceneAssetBatch(scene: Scene) {
  return requestProtectedAssetUrls(scene.externalId!,
    [scene.video_url, scene.audioUrl, scene.lowUrl, scene.pdfUrl].filter((url): url is string => Boolean(url)));
}

export function requireBatchAsset(assets: AssetResults, original?: string | null): string | null {
  if (!original) return null;
  const asset = assets[original];
  if (!asset?.url) throw new MembershipApiError(asset?.error || 'signing_failed');
  return asset.url;
}
