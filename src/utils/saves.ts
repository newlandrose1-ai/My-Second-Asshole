import type { SnipRecord } from '../types/game';
import { QUALITY_TIERS, TOURNAMENT_LADDER_NODES } from './gameData';

// Loads the player's saves and quietly repairs anything damaged, so a bad save can't crash the game.
// The msa_* key names and formats are what players already have on their devices: don't change them
// without a migration.

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function writeBackIfRepaired(key: string, original: string | null, cleaned: unknown) {
  try {
    const text = JSON.stringify(cleaned);
    if (original !== null && original !== text) localStorage.setItem(key, text);
  } catch {
    // ignore
  }
}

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
const OPTIONAL_TEXT = ['dietId', 'dietName', 'mealMainId', 'mealDrinkId', 'mealSideId', 'expression'];

export function loadSavedRecords(): SnipRecord[] {
  let original: string | null = null;
  try {
    original = localStorage.getItem('msa_records');
    const parsed: unknown = original ? JSON.parse(original) : [];
    const cleaned = (Array.isArray(parsed) ? parsed : [])
      .filter((rec) =>
        !rec || typeof rec !== 'object'
          ? false
          : isNumber(rec.lengthCm) && isNumber(rec.weightGrams) && isNumber(rec.totalPoints)
      )
      .map((rec) => {
        const next: Record<string, unknown> = { ...rec };
        for (const key of OPTIONAL_NUMBERS) {
          if (key in next && !isNumber(next[key])) delete next[key];
        }
        for (const key of OPTIONAL_TEXT) {
          if (key in next && typeof next[key] !== 'string') delete next[key];
        }
        if (next.gameMode !== 'TOURNAMENT' && next.gameMode !== 'PRECISION_SNIP') delete next.gameMode;
        if (!(typeof next.qualityTier === 'string' && next.qualityTier in QUALITY_TIERS)) delete next.qualityTier;
        next.unlockedAchievementIds = Array.isArray(next.unlockedAchievementIds)
          ? next.unlockedAchievementIds.filter((id) => typeof id === 'string')
          : undefined;
        return next as unknown as SnipRecord;
      });
    writeBackIfRepaired('msa_records', original, cleaned);
    return cleaned;
  } catch {
    writeBackIfRepaired('msa_records', original, []);
    return [];
  }
}

export function loadSavedAchievements(): string[] {
  let original: string | null = null;
  try {
    original = localStorage.getItem('msa_achievements');
    const parsed: unknown = original ? JSON.parse(original) : [];
    const cleaned = Array.isArray(parsed)
      ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string')))
      : [];
    writeBackIfRepaired('msa_achievements', original, cleaned);
    return cleaned;
  } catch {
    writeBackIfRepaired('msa_achievements', original, []);
    return [];
  }
}

// Counters such as trophies and wins: always a whole number, zero or more.
export function loadSavedCount(key: string): number {
  try {
    const original = localStorage.getItem(key);
    const value = Number(original || 0);
    const count = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
    if (original !== null && original !== String(count)) {
      try {
        localStorage.setItem(key, String(count));
      } catch {
        // ignore
      }
    }
    return count;
  } catch {
    return 0;
  }
}

export function loadSavedDefeatedNodeIds(): string[] {
  try {
    const original = localStorage.getItem('msa_ladder_defeated');
    const parsed: unknown = original ? JSON.parse(original) : [];
    if (!Array.isArray(parsed)) return [];
    const known = new Set(TOURNAMENT_LADDER_NODES.map((node) => node.id));
    return Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && known.has(id))));
  } catch {
    return [];
  }
}

export function loadSavedSelectedNodeId(): string {
  try {
    const original = localStorage.getItem('msa_ladder_selected');
    return original && TOURNAMENT_LADDER_NODES.some((node) => node.id === original)
      ? original
      : TOURNAMENT_LADDER_NODES[0].id;
  } catch {
    return TOURNAMENT_LADDER_NODES[0].id;
  }
}
