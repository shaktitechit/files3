import { getViewUrl } from '@/lib/api';

type CacheEntry = { url: string; expiresAt: number };

const CACHE = new Map<string, CacheEntry>();
const IN_FLIGHT = new Map<string, Promise<string>>();
const DEFAULT_TTL_MS = 2 * 60 * 1000;
const MAX_CONCURRENCY = 5;

let activeCount = 0;
const queue: Array<() => void> = [];

function runLimited<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeCount += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeCount -= 1;
          const next = queue.shift();
          if (next) next();
        });
    };
    if (activeCount < MAX_CONCURRENCY) start();
    else queue.push(start);
  });
}

export function getCachedViewUrlSync(fileId: string): string | null {
  const entry = CACHE.get(fileId);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    CACHE.delete(fileId);
    return null;
  }
  return entry.url;
}

export function getCachedViewUrl(token: string, fileId: string): Promise<string> {
  const sync = getCachedViewUrlSync(fileId);
  if (sync) return Promise.resolve(sync);

  const existing = IN_FLIGHT.get(fileId);
  if (existing) return existing;

  const promise = runLimited(async () => {
    const res = await getViewUrl(token, fileId);
    const ttl = res.expiresInSeconds
      ? Math.min(DEFAULT_TTL_MS, Math.max(15_000, (res.expiresInSeconds - 15) * 1000))
      : DEFAULT_TTL_MS;
    CACHE.set(fileId, { url: res.url, expiresAt: Date.now() + ttl });
    return res.url;
  }).finally(() => {
    IN_FLIGHT.delete(fileId);
  });

  IN_FLIGHT.set(fileId, promise);
  return promise;
}

export function invalidateViewUrl(fileId: string): void {
  CACHE.delete(fileId);
}
