const ASSET_CDN_BASE =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ASSET_CDN_URL || '')
    .trim()
    .replace(/\/+$/, '');

export function resolveAssetUrl(path: string): string {
  if (!path) return path;
  if (!ASSET_CDN_BASE || !path.startsWith('/assets/')) return path;
  return `${ASSET_CDN_BASE}${path}`;
}
