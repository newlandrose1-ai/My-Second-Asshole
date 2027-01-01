import {
  Competitor,
  JudgeScoreEntry,
  JudgesEvaluationResult,
  SnipRecord
} from '../types/game';
import { composeMealProfile } from './gameData';

/**
 * Tunable Post-Poop Olympic Judges Scoring Configuration.
 * Provisional values — intended for playtest balancing without altering core poop physics.
 */
export const JUDGES_SCORING_CONFIG = {
  /** Score out of 30 needed to win a Champion Bout (>= threshold wins). */
  /** Judges get fussier as you climb: food court strip, kitchens, market, atrium */
  winThresholdByTier: [17, 18, 18, 19] as const,
  minPerJudge: 1,
  maxPerJudge: 10,
  maxTotal: 30 as const,

  /** Judge 1 (Major Caliper): Player combat (len*12 + mass) divided by rival benchmark */
  caliperRatioBands: [
    { minRatio: 1.32, score: 10 },
    { minRatio: 1.18, score: 9 },
    { minRatio: 1.04, score: 8 },
    { minRatio: 0.94, score: 7 },
    { minRatio: 0.80, score: 6 },
    { minRatio: 0.65, score: 5 },
    { minRatio: 0.48, score: 4 },
    { minRatio: 0.30, score: 3 },
    { minRatio: 0.16, score: 2 }
  ] as const,
  /** When rival snaps mid-bout, judge caliber against 72% of rival's full target benchmark */
  rivalSnappedBenchmarkFactor: 0.72,
  /** Minimum benchmark floor when rival finished slightly under their nominal target */
  rivalActiveBenchmarkFloorFactor: 0.9,

  /** Judge 2 (Madame Form): Existing 0–100% qualityScore thresholds (10 requires >=94% + cleanCut) */
  formQualityBands: [
    { minQuality: 94, score: 10 },
    { minQuality: 84, score: 9 },
    { minQuality: 74, score: 8 },
    { minQuality: 62, score: 7 },
    { minQuality: 50, score: 6 },
    { minQuality: 36, score: 5 },
    { minQuality: 25, score: 4 }
  ] as const,
  droppedEarlyFormPenalty: 2,

  /** Judge 3 (Blitz Brody): Showmanship & Nerve weights */
  nerveCleanCutBase: 4.0,
  nerveDroppedEarlyBase: 2.5,
  nerveWaterRatioBonuses: [
    { minFill: 0.72, bonus: 2.0 },
    { minFill: 0.58, bonus: 1.4 },
    { minFill: 0.44, bonus: 0.8 }
  ] as const,
  nerveMinFillFallbackBonus: 0.2,
  nerveSmackBonuses: {
    threePlusClean: 3.0,
    twoClean: 2.2,
    oneClean: 1.4,
    slappedThenDropped: 0.5
  },
  nerveRivalSnappedBonus: 0.5,
  nerveGoldenBonus: 0.5,
  /** NGX gold stops: a bit more nerve, and one point off the pass mark */
  nerveGoldenBowlBonus: 0.5,
  goldenBowlThresholdDiscount: 1
} as const;

const clampJudgeScore = (raw: number): number =>
  Math.max(
    JUDGES_SCORING_CONFIG.minPerJudge,
    Math.min(JUDGES_SCORING_CONFIG.maxPerJudge, Math.round(raw))
  );

function scoreCaliperJudge(
  record: SnipRecord,
  opponent: Competitor | undefined
): JudgeScoreEntry {
  const oppName = opponent?.name || 'Rival';
  const oppTargetLen = opponent?.targetLength || 27;
  const oppMeal = opponent ? composeMealProfile(opponent.mealSelection) : null;
  const oppWeightMult = oppMeal?.bonusWeightMult ?? 1.15;
  const oppTargetCombat = oppTargetLen * 12 + oppTargetLen * 12 * oppWeightMult;

  const oppActualCombat = opponent
    ? opponent.status === 'snapped'
      ? oppTargetCombat * JUDGES_SCORING_CONFIG.rivalSnappedBenchmarkFactor
      : Math.max(
          oppTargetCombat * JUDGES_SCORING_CONFIG.rivalActiveBenchmarkFloorFactor,
          opponent.currentLength * 12 + opponent.currentWeight
        )
    : oppTargetCombat;

  const playerCombat = record.snapped ? 0 : record.lengthCm * 12 + record.weightGrams;
  const ratio = playerCombat / Math.max(100, oppActualCombat);

  let score: number;
  if (record.snapped) {
    score = clampJudgeScore(1 + (record.lengthCm / Math.max(15, oppTargetLen)) * 2.2);
  } else {
    score = 1;
    for (const band of JUDGES_SCORING_CONFIG.caliperRatioBands) {
      if (ratio >= band.minRatio) {
        score = band.score;
        break;
      }
    }
    if (record.droppedEarly) {
      score = clampJudgeScore(score - 1);
    }
  }

  let reactionLine = 'Measure holds.';
  if (record.snapped) {
    reactionLine = 'Broken tape!';
  } else if (score === 10) {
    reactionLine = 'Colossal mark!';
  } else if (score >= 8) {
    reactionLine = 'Heavy caliber!';
  } else if (score >= 6) {
    reactionLine = 'Respectable run.';
  } else {
    reactionLine = 'Short of rival.';
  }

  return {
    judgeId: 'caliper',
    name: 'Major Caliper',
    title: 'Size & Mass',
    criterion: 'Length + Weight vs Rival',
    score,
    reactionLine,
    breakdownNote: record.snapped
      ? `Snapped (${record.lengthCm.toFixed(1)} cm)`
      : `${record.lengthCm.toFixed(1)} cm · ${Math.round(record.weightGrams)}g vs ${oppName}`
  };
}

function scoreFormJudge(record: SnipRecord): JudgeScoreEntry {
  const quality = Math.round(record.qualityScore ?? 35);
  let score: number;

  if (record.snapped) {
    score = record.lengthCm >= 18 ? 2 : 1;
  } else {
    score = 3;
    for (const band of JUDGES_SCORING_CONFIG.formQualityBands) {
      if (quality >= band.minQuality) {
        score = band.score;
        break;
      }
    }
    if (record.droppedEarly) {
      score = clampJudgeScore(score - JUDGES_SCORING_CONFIG.droppedEarlyFormPenalty);
      score = Math.min(8, score);
    } else if (!record.cleanCut) {
      score = Math.min(8, score);
    }
  }

  let reactionLine = 'Tidy finish.';
  if (record.snapped) {
    reactionLine = 'C’est tragique!';
  } else if (record.droppedEarly) {
    reactionLine = 'Clumsy drop!';
  } else if (score === 10) {
    reactionLine = 'Pure artistry!';
  } else if (score >= 8) {
    reactionLine = 'Exquisite line!';
  } else if (score >= 6) {
    reactionLine = 'Solid craft.';
  } else {
    reactionLine = 'Rough texture.';
  }

  return {
    judgeId: 'form',
    name: 'Madame Form',
    title: 'Craft & Cut',
    criterion: 'Quality % + Clean Snip',
    score,
    reactionLine,
    breakdownNote: record.snapped
      ? 'Mid-push snap penalty'
      : record.droppedEarly
      ? `Dropped early (${quality}% qual)`
      : `Clean snip · ${quality}% quality`
  };
}

function scoreNerveJudge(
  record: SnipRecord,
  opponent: Competitor | undefined,
  waterDepthCm: number,
  goldenBowl: boolean
): JudgeScoreEntry {
  const smacks = record.smackCount ?? 0;
  const emotions = record.emotionsExperiencedCount ?? 1;
  const waterFill = record.lengthCm / Math.max(30, waterDepthCm);

  let score: number;
  if (record.snapped) {
    score = smacks > 0 ? 3 : record.lengthCm >= 15 ? 2 : 1;
  } else {
    let raw = record.cleanCut
      ? JUDGES_SCORING_CONFIG.nerveCleanCutBase
      : JUDGES_SCORING_CONFIG.nerveDroppedEarlyBase;

    let fillBonus: number = JUDGES_SCORING_CONFIG.nerveMinFillFallbackBonus;
    for (const band of JUDGES_SCORING_CONFIG.nerveWaterRatioBonuses) {
      if (waterFill >= band.minFill) {
        fillBonus = band.bonus;
        break;
      }
    }
    raw += fillBonus;
    if (goldenBowl) raw += JUDGES_SCORING_CONFIG.nerveGoldenBowlBonus;

    if (emotions >= 4) raw += 1.3;
    else if (emotions >= 3) raw += 0.9;
    else if (emotions >= 2) raw += 0.4;

    if (!record.droppedEarly) {
      if (smacks >= 3) raw += JUDGES_SCORING_CONFIG.nerveSmackBonuses.threePlusClean;
      else if (smacks === 2) raw += JUDGES_SCORING_CONFIG.nerveSmackBonuses.twoClean;
      else if (smacks === 1) raw += JUDGES_SCORING_CONFIG.nerveSmackBonuses.oneClean;
    } else if (smacks >= 1) {
      raw += JUDGES_SCORING_CONFIG.nerveSmackBonuses.slappedThenDropped;
    }

    if (opponent?.status === 'snapped' && record.lengthCm >= 12) {
      raw += JUDGES_SCORING_CONFIG.nerveRivalSnappedBonus;
    }
    if (record.goldenAscended) {
      raw += JUDGES_SCORING_CONFIG.nerveGoldenBonus;
    }

    score = clampJudgeScore(raw);
  }

  let reactionLine = 'Crowd likes it!';
  if (record.snapped) {
    reactionLine = 'Blew the landing!';
  } else if (score === 10) {
    reactionLine = 'ALL-TIME SHOW!';
  } else if (score >= 8) {
    reactionLine = 'Pure nerve!';
  } else if (smacks === 0 && score < 7) {
    reactionLine = 'Played it safe!';
  } else if (score >= 6) {
    reactionLine = 'Good poise!';
  } else {
    reactionLine = 'Needs flair!';
  }

  return {
    judgeId: 'nerve',
    name: 'Blitz Brody',
    title: 'Nerve & Flair',
    criterion: 'Water Risk + Smacks + Vibe',
    score,
    reactionLine,
    breakdownNote: record.snapped
      ? 'Lost crowd on snap'
      : smacks > 0
      ? `${smacks} cheek smack${smacks > 1 ? 's' : ''} · ${Math.round(waterFill * 100)}% depth`
      : `0 smacks · ${Math.round(waterFill * 100)}% depth`
  };
}

// ---- NGX alien guest judges ----
const GUEST_GLYPHS = ['⌬', '⏃', '⌖', '⍜', '⌭', '⍾', '⎔', '⌘', '⏚', '✦'];
const GUEST_JUDGE_NAMES = ['⌬⏃⌖-9', '⍜⌭⍾', '⎔⌘⏚'];
const GUEST_MOODS = [-0.2, 0.1, 0.1];

/** Who turns up: usually one guest, sometimes two, now and then all three. */
export const rollGuestJudges = (random: () => number = Math.random): number => {
  if (random() >= 0.35) return 1;
  return random() < 0.1 / 0.35 ? 3 : 2;
};

/** Their numbers, in their numbers. */
const toGlyphs = (score: number): string =>
  score === 10
    ? '✦✦✦'
    : GUEST_GLYPHS[score - 1] + GUEST_GLYPHS[(score * 3) % 9] + GUEST_GLYPHS[(score * 7) % 9];

/** Guests follow the bench's average, nudged by how polished the specimen is. */
function scoreGuestJudge(record: SnipRecord, bench: JudgeScoreEntry[], seat: number): JudgeScoreEntry {
  const average = bench.reduce((sum, judge) => sum + judge.score, 0) / bench.length;
  const polish = ((record.qualityScore ?? 35) - 85) / 75;
  const score = clampJudgeScore(average + GUEST_MOODS[seat] + polish - (record.snapped ? 2.5 : 0));
  return {
    judgeId: `guest_${seat + 1}`,
    name: GUEST_JUDGE_NAMES[seat],
    title: '◆ NGX Guest Judge',
    criterion: 'Guest verdict',
    score,
    reactionLine:
      score === 10 ? '◆ Perfect!' : score >= 8 ? '◆ Impressed' : score >= 5 ? '◆ Verdict' : '◆ Unimpressed',
    breakdownNote: '◆ Guest judge',
    isGuest: true,
    alienVariant: seat,
    glyphScore: toGlyphs(score)
  };
}

export function evaluateChampionBoutWithJudges(
  record: SnipRecord,
  opponent: Competitor | undefined,
  waterDepthCm: number,
  tier: number = 1,
  { guestCount = 0, goldenBowl = false }: { guestCount?: number; goldenBowl?: boolean } = {}
): JudgesEvaluationResult {
  const j1 = scoreCaliperJudge(record, opponent);
  const j2 = scoreFormJudge(record);
  const j3 = scoreNerveJudge(record, opponent, waterDepthCm, goldenBowl);
  const bench = [j1, j2, j3];
  const judges = [
    ...bench,
    ...GUEST_JUDGE_NAMES.slice(0, guestCount).map((_, seat) => scoreGuestJudge(record, bench, seat))
  ];

  const totalScore = judges.reduce((sum, judge) => sum + judge.score, 0);
  // Guests raise the maximum, so the pass mark grows with them
  const maxTotal = judges.length * JUDGES_SCORING_CONFIG.maxPerJudge;
  const thresholds = JUDGES_SCORING_CONFIG.winThresholdByTier;
  const passOutOf30 =
    thresholds[Math.max(0, Math.min(thresholds.length - 1, Math.round(tier)))] -
    (goldenBowl ? JUDGES_SCORING_CONFIG.goldenBowlThresholdDiscount : 0);
  const winThreshold = Math.round((passOutOf30 / JUDGES_SCORING_CONFIG.maxTotal) * maxTotal);
  const won = totalScore >= winThreshold;

  return {
    judges,
    totalScore,
    maxTotal,
    goldenBowl,
    winThreshold,
    won,
    isPerfect: totalScore === maxTotal,
    opponentName: opponent?.name || 'Rival',
    opponentLengthCm: opponent?.currentLength || 0,
    opponentStatus: opponent?.status || 'snipped',
    playerLengthCm: record.lengthCm,
    playerWeightGrams: record.weightGrams,
    playerQualityScore: Math.round(record.qualityScore ?? 35),
    snapped: record.snapped,
    cleanCut: record.cleanCut,
    droppedEarly: Boolean(record.droppedEarly)
  };
}
