import { getAllAuthInstances } from '../firebase';

let activeAuthToken: string | null = null;
let sharedRefreshPromise: Promise<string | null> | null = null;
let rateLimitedUntilMs = 0;

interface CachedGetEntry {
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  bodyText: string;
  expiresAt: number;
}

const inFlightGetRequests = new Map<string, Promise<Response>>();
const recentGetCache = new Map<string, CachedGetEntry>();
const MAX_GET_CACHE_ENTRIES = 60;

// Short micro-cache (ms) for high-frequency GET endpoints to prevent duplicate bursts
const MICRO_CACHE_TTL_MS: Array<{ prefix: string; ttlMs: number }> = [
  { prefix: '/api/app-config', ttlMs: 30_000 },
  { prefix: '/api/auth/domain-check', ttlMs: 60_000 },
  { prefix: '/api/users/online', ttlMs: 4_000 },
  { prefix: '/api/rooms', ttlMs: 2_500 },
  { prefix: '/api/friends', ttlMs: 3_000 },
  { prefix: '/api/og-packet/packages', ttlMs: 15_000 },
  { prefix: '/api/og-packet/config', ttlMs: 15_000 },
  { prefix: '/api/rules', ttlMs: 30_000 },
];

export function setApiAuthToken(token: string | null): void {
  activeAuthToken = token || null;
}

export function getApiAuthToken(): string | null {
  return activeAuthToken;
}

export function isRateLimitActive(): boolean {
  return Date.now() < rateLimitedUntilMs;
}

export function getRateLimitRemainingMs(): number {
  return Math.max(0, rateLimitedUntilMs - Date.now());
}

export function markRateLimited(retryAfterMs: number): void {
  const safeMs = Math.min(30_000, Math.max(1_000, Math.round(retryAfterMs)));
  rateLimitedUntilMs = Math.max(rateLimitedUntilMs, Date.now() + safeMs);
}

export function clearApiResponseCache(): void {
  recentGetCache.clear();
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return `${input.pathname}${input.search}`;
  return input.url;
}

function getMicroCacheTtl(url: string): number {
  for (const rule of MICRO_CACHE_TTL_MS) {
    if (url === rule.prefix || url.startsWith(`${rule.prefix}?`)) {
      return rule.ttlMs;
    }
  }
  return 0;
}

export function parseRetryAfterMs(resp: Response, fallbackMs: number): number {
  const raw = resp.headers.get('Retry-After');
  if (!raw) return fallbackMs;
  const asSeconds = Number(raw);
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.min(30_000, Math.max(500, Math.round(asSeconds * 1000)));
  }
  const asDate = Date.parse(raw);
  if (Number.isFinite(asDate)) {
    return Math.min(30_000, Math.max(500, asDate - Date.now()));
  }
  return fallbackMs;
}

function sleepWithJitter(baseMs: number): Promise<void> {
  const jitter = Math.floor(Math.random() * 250);
  return new Promise((resolve) => {
    setTimeout(resolve, baseMs + jitter);
  });
}

function buildCachedResponse(entry: CachedGetEntry): Response {
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
  });
}

export async function refreshSharedSessionToken(): Promise<string | null> {
  if (sharedRefreshPromise) {
    return sharedRefreshPromise;
  }
  if (isRateLimitActive()) {
    return null;
  }
  const task = (async (): Promise<string | null> => {
    try {
      const fbUser = getAllAuthInstances().find((inst) => inst.currentUser)?.currentUser ?? null;
      if (!fbUser) return null;
      const idToken = await fbUser.getIdToken(true);
      const verifyResp = await fetch('/api/auth/verify-firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      });
      if (verifyResp.status === 429) {
        rateLimitedUntilMs = Date.now() + parseRetryAfterMs(verifyResp, 8_000);
        return null;
      }
      const verifyData = (await verifyResp.json().catch(() => null)) as {
        ok?: boolean;
        token?: string;
      } | null;
      if (verifyResp.ok && verifyData?.ok && verifyData.token) {
        activeAuthToken = verifyData.token;
        return verifyData.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      sharedRefreshPromise = null;
    }
  })();
  sharedRefreshPromise = task;
  return task;
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = String(init.method || 'GET').toUpperCase();
  const url = resolveRequestUrl(input);
  const isGet = method === 'GET' && !init.body;

  if (!isGet) {
    // Any mutation invalidates GET micro-cache so reads immediately see updated server state
    recentGetCache.clear();
  }

  // Serve from short micro-cache for identical GET bursts
  if (isGet && init.cache !== 'no-store') {
    const cached = recentGetCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return buildCachedResponse(cached);
    }
    if (cached) {
      recentGetCache.delete(url);
    }
  }

  // Deduplicate identical in-flight GET requests (prevents thundering herd across components)
  if (isGet && !init.signal) {
    const existing = inFlightGetRequests.get(url);
    if (existing) {
      const sharedResp = await existing;
      return sharedResp.clone();
    }
  }

  const execute = (token: string | null) => {
    const headers = new Headers(init.headers || {});
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, {
      ...init,
      credentials: 'include',
      headers,
    });
  };

  const runWithBackoff = async (): Promise<Response> => {
    // If another request already hit upstream 429, pause briefly before issuing a GET retry
    if (isGet && isRateLimitActive()) {
      const waitMs = Math.min(4_000, getRateLimitRemainingMs());
      if (waitMs > 0) {
        await sleepWithJitter(waitMs);
      }
    }

    let resp = await execute(activeAuthToken);

    if (resp.status === 401) {
      const refreshedToken = await refreshSharedSessionToken();
      if (refreshedToken) {
        resp = await execute(refreshedToken);
      }
    }

    // Controlled exponential backoff on HTTP 429 or transient 502/503 for idempotent GETs only
    if (isGet && (resp.status === 429 || resp.status === 502 || resp.status === 503)) {
      const maxRetries = resp.status === 429 ? 2 : 1;
      for (let attempt = 0; attempt < maxRetries; attempt++) {
        if (init.signal?.aborted) break;
        const backoffBase =
          resp.status === 429
            ? parseRetryAfterMs(resp, 1500 * Math.pow(2, attempt))
            : 700 * Math.pow(2, attempt);
        if (resp.status === 429) {
          rateLimitedUntilMs = Math.max(rateLimitedUntilMs, Date.now() + backoffBase);
        }
        await sleepWithJitter(Math.min(10_000, backoffBase));
        if (init.signal?.aborted) break;
        resp = await execute(activeAuthToken);
        if (resp.status !== 429 && resp.status !== 502 && resp.status !== 503) {
          break;
        }
      }
    }

    if (resp.status === 429) {
      rateLimitedUntilMs = Math.max(rateLimitedUntilMs, Date.now() + parseRetryAfterMs(resp, 8_000));
    }

    const ttlMs = isGet && resp.ok ? getMicroCacheTtl(url) : 0;
    if (ttlMs > 0) {
      try {
        const cloned = resp.clone();
        const bodyText = await cloned.text();
        if (recentGetCache.size >= MAX_GET_CACHE_ENTRIES) {
          const oldestKey = recentGetCache.keys().next().value;
          if (oldestKey) recentGetCache.delete(oldestKey);
        }
        recentGetCache.set(url, {
          status: resp.status,
          statusText: resp.statusText,
          headers: Array.from(resp.headers.entries()),
          bodyText,
          expiresAt: Date.now() + ttlMs,
        });
      } catch {
        // Ignore body clone/cache failure
      }
    }

    return resp;
  };

  if (isGet && !init.signal) {
    const promise = runWithBackoff().finally(() => {
      if (inFlightGetRequests.get(url) === promise) {
        inFlightGetRequests.delete(url);
      }
    });
    inFlightGetRequests.set(url, promise);
    const result = await promise;
    return result.clone();
  }

  return runWithBackoff();
}
