import { lazy, type ComponentType } from 'react';

// Each screen is its own small download. If one fails to arrive we retry once, and if a
// new deploy has replaced the file, we reload the page (at most once a minute).
const CHUNK_RELOAD_KEY = 'msa_chunk_reload_at';

function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /chunk|dynamically imported module|importing a module script failed|failed to fetch/i.test(text);
}

export async function importWithRetry<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return load();
  }
}

function reloadForFreshChunks(): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // storage blocked: still reload
  }
  window.location.reload();
  return true;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await importWithRetry(load);
    } catch (error) {
      if (isChunkLoadError(error) && reloadForFreshChunks()) return new Promise<never>(() => {});
      throw error;
    }
  });
}
