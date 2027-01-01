import { SnipRecord } from '../types/game';
import { QUALITY_TIERS, TOURNAMENT_LADDER_NODES } from './gameData';

// Everything the game reads from or writes to localStorage outside of meals and skins.
// The msa_* names and formats are live on players' devices. Do not rename them.
//
// Loaders repair bad data instead of crashing on it: one broken record gets dropped,
// the rest survive.

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: the game still plays, it just won't remember.
  }
};

const parseArray = (raw: string | null): unknown[] => {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Write the cleaned version back, but only when there was something there and it changed. */
const repair = (key: string, raw: string | null, cleaned: unknown) => {
  const next = JSON.stringify(cleaned);
  if (raw !== null && raw !== next) write(key, next);
};

const OPTIONAL_NUMBERS = [
  'peakTension',
  'cleanBonus',
  'weightBonus',
  'timestamp',
  'qualityScore',
  'qualityMultiplier',
  'qualityBonus',
  'emotionsExperiencedCount',
  'smackCount',
  'smackBonus',
  'precisionTargetCm',
  'precisionErrorCm'
];
const OPTIONAL_STRINGS = ['dietId', 'dietName', 'mealMainId', 'mealDrinkId', 'mealSideId', 'expression'];

export const loadRecords = (): SnipRecord[] => {
  const raw = read('msa_records');
  const cleaned = parseArray(raw)
    .filter((entry): entry is Record<string, unknown> => {
      if (!entry || typeof entry !== 'object') return false;
      const rec = entry as Record<string, unknown>;
      return isNumber(rec.lengthCm) && isNumber(rec.weightGrams) && isNumber(rec.totalPoints);
    })
    .map((entry) => {
      const rec = { ...entry };
      for (const key of OPTIONAL_NUMBERS) if (key in rec && !isNumber(rec[key])) delete rec[key];
      for (const key of OPTIONAL_STRINGS) if (key in rec && typeof rec[key] !== 'string') delete rec[key];
      if (rec.gameMode !== 'TOURNAMENT' && rec.gameMode !== 'PRECISION_SNIP') delete rec.gameMode;
      if (!(typeof rec.qualityTier === 'string' && rec.qualityTier in QUALITY_TIERS)) delete rec.qualityTier;
      rec.unlockedAchievementIds = Array.isArray(rec.unlockedAchievementIds)
        ? rec.unlockedAchievementIds.filter((id) => typeof id === 'string')
        : undefined;
      return rec as unknown as SnipRecord;
    });
  repair('msa_records', raw, cleaned);
  return cleaned;
};
export const saveRecords = (records: SnipRecord[]) => write('msa_records', JSON.stringify(records));
export const clearRecords = () => write('msa_records', null);

export const loadAchievements = (): string[] => {
  const raw = read('msa_achievements');
  const cleaned = Array.from(new Set(parseArray(raw).filter((id): id is string => typeof id === 'string')));
  repair('msa_achievements', raw, cleaned);
  return cleaned;
};
export const saveAchievementIds = (ids: string[]) => write('msa_achievements', JSON.stringify(ids));

/** A whole number, zero or more. Anything else gets tidied up. */
const loadCount = (key: string): number => {
  const raw = read(key);
  const value = Number(raw || 0);
  const count = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  if (raw !== null && raw !== String(count)) write(key, String(count));
  return count;
};
export const loadTrophies = () => loadCount('msa_trophies');
export const saveTrophies = (count: number) => write('msa_trophies', String(count));

// ---- Portrait wins: how many the account has, and how many are still waiting to go up ----
export const loadPortraitWins = () => ({
  saved: loadCount('msa_portrait_wins'),
  waiting: loadCount('msa_portrait_wins_pending')
});
export const savePortraitWins = ({ saved, waiting }: { saved: number; waiting: number }) => {
  if (saved > 0) write('msa_portrait_wins', String(saved));
  write('msa_portrait_wins_pending', waiting > 0 ? String(waiting) : null);
};

// ---- The climb. Survives a refresh, so closing the tab no longer costs you the ladder. ----
export const loadDefeatedNodes = (): string[] => {
  const known = new Set(TOURNAMENT_LADDER_NODES.map((node) => node.id));
  return Array.from(
    new Set(
      parseArray(read('msa_ladder_defeated')).filter((id): id is string => typeof id === 'string' && known.has(id))
    )
  );
};
export const saveDefeatedNodes = (ids: string[]) => write('msa_ladder_defeated', JSON.stringify(ids));

export const loadSelectedNode = (): string => {
  const saved = read('msa_ladder_selected');
  return saved && TOURNAMENT_LADDER_NODES.some((node) => node.id === saved) ? saved : TOURNAMENT_LADDER_NODES[0].id;
};
export const saveSelectedNode = (id: string) => write('msa_ladder_selected', id);

// ---- Flags ----
export const loadHasPlayed = () => read('msa_has_played') === '1';
export const loadNewClimb = () => read('msa_new_climb') === '1';
/** First push of a climb: the door now offers CONTINUE. */
export const markPlayed = () => {
  write('msa_has_played', '1');
  write('msa_new_climb', null);
};
/** Won the lot: the door goes back to a fresh start. */
export const markClimbWon = () => {
  write('msa_has_played', null);
  write('msa_new_climb', '1');
};

export const loadSoundEnabled = () => read('msa_sound_enabled') !== '0';
export const saveSoundEnabled = (on: boolean) => write('msa_sound_enabled', on ? '1' : '0');
