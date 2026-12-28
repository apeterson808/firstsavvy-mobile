import AsyncStorage from '@react-native-async-storage/async-storage';

// Supabase egress is metered, so every read is cached on-device for a short
// window: repeat visits within the TTL cost zero data transfer. If a request
// fails (for example while the project is quota-restricted), the last cached
// copy is served even when stale so screens still render.
const PREFIX = 'query-cache:';
const TTL_MS = 10 * 60 * 1000;

interface CachedPayload {
  at: number;
  data: unknown;
}

interface QueryResult<T> {
  data: T | null;
  error: unknown;
}

export async function cachedQuery<T>(
  key: string,
  fetcher: () => PromiseLike<QueryResult<T>>,
  force = false,
): Promise<QueryResult<T>> {
  const cacheKey = PREFIX + key;
  let cached: CachedPayload | null = null;
  try {
    const raw = await AsyncStorage.getItem(cacheKey);
    if (raw) cached = JSON.parse(raw) as CachedPayload;
  } catch {
    cached = null;
  }

  if (!force && cached && Date.now() - cached.at < TTL_MS) {
    return { data: cached.data as T | null, error: null };
  }

  const result = await fetcher();
  if (!result.error && result.data !== null) {
    try {
      await AsyncStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data: result.data }));
    } catch {
      // Storage full or unavailable: caching is best-effort only.
    }
    return result;
  }

  if (cached) return { data: cached.data as T | null, error: null };
  return result;
}
