const CHUNK_RELOAD_STORAGE_KEY = 'mm_chunk_reload_at';

export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : String(err ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Unable to preload CSS|error loading dynamically imported module/i.test(
    msg
  );
}

/**
 * Reloads the page at most once per 15s when a stale tab hits a 404 hashed chunk after deploy.
 * Because active holds are stored server-side by `sessionId` in localStorage, reloading cleanly
 * restores every seat in the customer's cart automatically.
 */
export function triggerSafeChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
    if (Date.now() - last < 15_000) return false;
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
