import type { MealSelection, PlayerSkinId } from '../types/game';
import {
  DEFAULT_MEAL_SELECTION,
  DEFAULT_PLAYER_SKIN_ID,
  composeMealProfile,
  getPlayerSkin,
  normalizeMealSelection,
  saveMealSelection,
  savePlayerSkin
} from './gameData';

// With NGX off, the base game must be unchanged. So NGX picks (Nurse Brenda, NGX meal parts) go back
// to defaults, and the original picks are stashed here to come back when NGX is switched on again.
const STASH_KEY = 'msa_ngx_stashed_picks';

export function clearStashedPicks() {
  try {
    localStorage.removeItem(STASH_KEY);
  } catch {
    // ignore
  }
}

export function hasNgxPicks(skinId: PlayerSkinId, meal: MealSelection): boolean {
  const profile = composeMealProfile(meal);
  return !!(getPlayerSkin(skinId).ngx || profile.main.ngx || profile.drink.ngx || profile.side.ngx);
}

export function resolvePicksForNgx(
  ngxActive: boolean,
  skinId: PlayerSkinId,
  meal: MealSelection
): { skinId: PlayerSkinId; meal: MealSelection; reset: boolean } {
  if (ngxActive || !hasNgxPicks(skinId, meal)) return { skinId, meal, reset: false };
  try {
    localStorage.setItem(STASH_KEY, JSON.stringify({ skinId, meal }));
  } catch {
    // ignore
  }
  const profile = composeMealProfile(meal);
  const baseSkinId = getPlayerSkin(skinId).ngx ? DEFAULT_PLAYER_SKIN_ID : skinId;
  const baseMeal: MealSelection = {
    mainId: profile.main.ngx ? DEFAULT_MEAL_SELECTION.mainId : meal.mainId,
    drinkId: profile.drink.ngx ? DEFAULT_MEAL_SELECTION.drinkId : meal.drinkId,
    sideId: profile.side.ngx ? DEFAULT_MEAL_SELECTION.sideId : meal.sideId
  };
  savePlayerSkin(baseSkinId);
  saveMealSelection(baseMeal);
  return { skinId: baseSkinId, meal: baseMeal, reset: true };
}

export function loadStashedPicks(): { skinId: PlayerSkinId; meal: MealSelection } | null {
  try {
    const text = localStorage.getItem(STASH_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      skinId: getPlayerSkin(parsed.skinId).id === parsed.skinId ? parsed.skinId : DEFAULT_PLAYER_SKIN_ID,
      meal: normalizeMealSelection(parsed.meal)
    };
  } catch {
    return null;
  }
}
