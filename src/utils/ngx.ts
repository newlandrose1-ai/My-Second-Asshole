import { MealSelection, PlayerSkinId } from '../types/game';
import {
  composeMealProfile,
  DEFAULT_MEAL_SELECTION,
  DEFAULT_PLAYER_SKIN_ID,
  getPlayerSkin,
  normalizeMealSelection,
  saveMealSelection,
  savePlayerSkin
} from './gameData';

// NGX: the optional layer on top of the free game. Two questions decide everything:
//   owned  - does this player have the pass?
//   on     - have they got it switched on?
// It's only live when both are true. With it off, the base game must play exactly the same.
//
// The pass itself is checked with Portrait, in portrait.ts. Here we only trust the answer
// that check last left on this device, and only for a week.

export const NGX_PASS_URL = 'https://thefineline.io/portrait';

const OWNED_KEY = 'msa_ngx_owned';
const OWNED_AT_KEY = 'msa_ngx_owned_at';
const ON_KEY = 'msa_ngx_on';
const STASH_KEY = 'msa_ngx_stashed_picks';
const REVEALED_KEY = 'msa_midwife_revealed';
const PASS_MEMORY_MS = 7 * 24 * 60 * 60 * 1000;

/** Test builds only: `npm run dev:ngx` and `build:ngx` hand everyone the pass. Never deploy one to live. */
export const NGX_PREVIEW_BUILD = import.meta.env.VITE_NGX_PREVIEW === '1';

export const loadNgxOwned = (): boolean => {
  if (NGX_PREVIEW_BUILD) return true;
  try {
    if (localStorage.getItem(OWNED_KEY) !== '1') return false;
    const savedAt = localStorage.getItem(OWNED_AT_KEY);
    // Passes remembered before we kept a date: start their week now
    if (savedAt === null) {
      localStorage.setItem(OWNED_AT_KEY, String(Date.now()));
      return true;
    }
    const at = Number(savedAt);
    if (!Number.isFinite(at) || at <= 0 || at > Date.now()) {
      localStorage.removeItem(OWNED_KEY);
      localStorage.removeItem(OWNED_AT_KEY);
      return false;
    }
    return Date.now() - at < PASS_MEMORY_MS;
  } catch {
    return false;
  }
};

/** What Portrait just told us. Only portrait.ts should call this. */
export const saveNgxOwned = (owned: boolean) => {
  try {
    localStorage.setItem(OWNED_KEY, owned ? '1' : '0');
    localStorage.setItem(OWNED_AT_KEY, String(Date.now()));
  } catch {
    // we'll ask again next visit
  }
};

/** On by default: buy it and it's there. */
export const loadNgxOn = (): boolean => {
  try {
    return localStorage.getItem(ON_KEY) !== '0';
  } catch {
    return true;
  }
};
export const saveNgxOn = (on: boolean) => {
  try {
    localStorage.setItem(ON_KEY, on ? '1' : '0');
  } catch {
    // not remembered, still works this visit
  }
};

export const loadBrendaRevealed = (): boolean => {
  try {
    return localStorage.getItem(REVEALED_KEY) === '1';
  } catch {
    return false;
  }
};
export const saveBrendaRevealed = () => {
  try {
    localStorage.setItem(REVEALED_KEY, '1');
  } catch {
    // she'll just do her entrance again
  }
};

// ---- Brenda and the NGX meals when the switch goes off ----
// They're swapped for base picks, and the originals are put aside for when it's back on.

export interface Loadout {
  skinId: PlayerSkinId;
  meal: MealSelection;
}

export const hasNgxPicks = ({ skinId, meal }: Loadout): boolean => {
  const { main, drink, side } = composeMealProfile(meal);
  return Boolean(getPlayerSkin(skinId).ngx || main.ngx || drink.ngx || side.ngx);
};

/** Swap NGX picks for base ones and remember them. Null when there was nothing to swap. */
export const stashNgxPicks = (loadout: Loadout): Loadout | null => {
  if (!hasNgxPicks(loadout)) return null;
  try {
    localStorage.setItem(STASH_KEY, JSON.stringify(loadout));
  } catch {
    // they'll have to pick again
  }
  const { main, drink, side } = composeMealProfile(loadout.meal);
  const base: Loadout = {
    skinId: getPlayerSkin(loadout.skinId).ngx ? DEFAULT_PLAYER_SKIN_ID : loadout.skinId,
    meal: {
      mainId: main.ngx ? DEFAULT_MEAL_SELECTION.mainId : loadout.meal.mainId,
      drinkId: drink.ngx ? DEFAULT_MEAL_SELECTION.drinkId : loadout.meal.drinkId,
      sideId: side.ngx ? DEFAULT_MEAL_SELECTION.sideId : loadout.meal.sideId
    }
  };
  savePlayerSkin(base.skinId);
  saveMealSelection(base.meal);
  return base;
};

/** Once the player picks something themselves, the old picks are history. */
export const forgetStashedPicks = () => {
  try {
    localStorage.removeItem(STASH_KEY);
  } catch {
    // nothing to forget
  }
};

export const restoreNgxPicks = (): Loadout | null => {
  try {
    const raw = localStorage.getItem(STASH_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== 'object') return null;
    const loadout: Loadout = { skinId: getPlayerSkin(saved.skinId).id, meal: normalizeMealSelection(saved.meal) };
    forgetStashedPicks();
    savePlayerSkin(loadout.skinId);
    saveMealSelection(loadout.meal);
    return loadout;
  } catch {
    return null;
  }
};
