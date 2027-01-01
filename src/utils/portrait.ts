// Portrait account (thefineline.io) and NGX access.
// NGX is the optional $5 layer. The server decides who owns it; this only remembers the last
// answer so the game still works offline, for up to 7 days.
const NGX_OWNED_KEY = 'msa_ngx_owned';
const NGX_OWNED_AT_KEY = 'msa_ngx_owned_at';
const NGX_ON_KEY = 'msa_ngx_on';
const OWNED_CACHE_MS = 7 * 24 * 60 * 60 * 1000;

// Test builds (npm run dev:ngx) play as if NGX is owned, and never talk to Portrait.
export const NGX_PREVIEW_BUILD = import.meta.env.VITE_NGX_PREVIEW === '1';

export const PORTRAIT_URL = 'https://thefineline.io/portrait';

function fetchWithTimeout(url: string, init: RequestInit, ms = 4000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export function isNgxOwnedCached(): boolean {
  if (NGX_PREVIEW_BUILD) return true;
  try {
    if (localStorage.getItem(NGX_OWNED_KEY) !== '1') return false;
    const savedAt = localStorage.getItem(NGX_OWNED_AT_KEY);
    if (savedAt === null) {
      // Older save with no date: start the 7 days now.
      try {
        localStorage.setItem(NGX_OWNED_AT_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      return true;
    }
    const at = Number(savedAt);
    if (!Number.isFinite(at) || at <= 0 || at > Date.now()) {
      try {
        localStorage.removeItem(NGX_OWNED_KEY);
        localStorage.removeItem(NGX_OWNED_AT_KEY);
      } catch {
        // ignore
      }
      return false;
    }
    return Date.now() - at < OWNED_CACHE_MS;
  } catch {
    return false;
  }
}

function cacheNgxOwned(owned: boolean) {
  try {
    localStorage.setItem(NGX_OWNED_KEY, owned ? '1' : '0');
    localStorage.setItem(NGX_OWNED_AT_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

let latestEntitlementCheck = 0;

// Ask the server whether the signed-in Portrait account owns NGX. Only the newest check counts.
export async function checkNgxOwned(): Promise<boolean> {
  if (NGX_PREVIEW_BUILD) return true;
  const check = ++latestEntitlementCheck;
  const isStale = () => check !== latestEntitlementCheck;
  try {
    const res = await fetchWithTimeout('https://thefineline.io/api/entitlement', { credentials: 'include' });
    if (isStale() || !res.ok) return isNgxOwnedCached();
    const data = await res.json();
    if (isStale() || !data || typeof data.signedIn !== 'boolean') return isNgxOwnedCached();
    const owned = !!(data.signedIn && data.ngx);
    cacheNgxOwned(owned);
    return owned;
  } catch {
    return isNgxOwnedCached();
  }
}

export type PortraitSaveStatus = 'saving' | 'saved' | 'signed-out' | 'error';

export async function savePortraitRecords(
  records: { msaBestScore: number; msaLongestCm: number; msaWins: number },
  bestCard: Record<string, unknown>
): Promise<Exclude<PortraitSaveStatus, 'saving'>> {
  try {
    const res = await fetchWithTimeout('https://thefineline.io/api/records', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ game: 'My Second Asshole', records, cards: { msaBest: bestCard } })
    });
    return res.ok ? 'saved' : res.status === 401 ? 'signed-out' : 'error';
  } catch {
    return 'error';
  }
}

export function isNgxSwitchedOn(): boolean {
  try {
    return localStorage.getItem(NGX_ON_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveNgxSwitch(on: boolean) {
  try {
    localStorage.setItem(NGX_ON_KEY, on ? '1' : '0');
  } catch {
    // ignore
  }
}

export function isNgxActive(): boolean {
  return isNgxOwnedCached() && isNgxSwitchedOn();
}
