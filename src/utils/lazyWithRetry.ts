import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { getRateLimitRemainingMs, isRateLimitActive } from './apiClient';

const CHUNK_RELOAD_STORAGE_KEY = 'og_velocity_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 30_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const name = error instanceof Error ? error.name : '';
  return (
    name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Unable to preload CSS/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Outdated Optimize Dep/i.test(message) ||
    /Rate exceeded/i.test(message)
  );
}

export function clearChunkReloadGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function triggerManualChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const lastRaw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastTs = lastRaw ? Number(lastRaw) : 0;
    if (Number.isFinite(lastTs) && lastTs > 0 && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 3
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    const delays = [750, 1800, 3500];

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        if (isRateLimitActive()) {
          const remaining = Math.min(8_000, getRateLimitRemainingMs());
          if (remaining > 0) {
            await waitMs(remaining);
          }
        }
        const mod = await importer();
        return mod;
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err)) {
          throw err;
        }
        if (attempt < retries) {
          const baseDelay = delays[attempt] ?? 3500;
          const jitter = Math.floor(Math.random() * 350);
          await waitMs(baseDelay + jitter);
        }
      }
    }

    throw lastError;
  });
}
