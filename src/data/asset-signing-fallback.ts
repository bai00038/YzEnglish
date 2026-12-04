import type { SignedAssetBatch } from './asset-signing-cache';

/** Fall back through the existing single signer; never synthesize a media URL. */
export async function assetBatchWithFallback(
  keys: string[], batch: () => Promise<SignedAssetBatch>, single: (key: string) => Promise<string>, now = Date.now,
): Promise<SignedAssetBatch> {
  let result: SignedAssetBatch;
  try { result = await batch(); }
  catch { result = { assets: {}, expiresAt: new Date(now() + 60_000).toISOString() }; }
  const missing = keys.filter(key => !result.assets[key]?.url);
  if (!missing.length) return result;
  const assets = { ...result.assets };
  await Promise.all(missing.map(async key => {
    try { assets[key] = { url: await single(key) }; }
    catch (error) { assets[key] = { error: typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : 'signing_failed' }; }
  }));
  // Fallback results are deliberately short-lived; a later load can retry batch.
  return { assets, expiresAt: new Date(Math.min(Date.parse(result.expiresAt), now() + 60_000)).toISOString() };
}
