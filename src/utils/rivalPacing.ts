import { Competitor } from '../types/game';
import { composeMealProfile } from './gameData';

/** How a rival paces a bout: push, ease off before it hurts, push again, snip at their target. */
export const RIVAL_PACING = {
  tickSec: 0.05,
  /** Strain where they ease off, give or take the wobble */
  easeAt: 75,
  easeWobble: 6,
  /** Strain where they start pushing again */
  resumeAt: 38,
  /** Strain let off per tick while easing */
  easePerTick: 2,
  strainPerTick: 1.4
} as const;

export const isRivalDone = (rival: Competitor): boolean =>
  rival.status === 'snipped' || rival.status === 'snapped';

/** One tick of a rival's bout. */
export function stepRival(rival: Competitor, random: () => number = Math.random): Competitor {
  if (isRivalDone(rival)) return rival;
  const meal = composeMealProfile(rival.mealSelection);

  let easing = rival.easing ?? false;
  if (easing && rival.tension <= RIVAL_PACING.resumeAt) easing = false;
  else if (!easing && rival.tension >= RIVAL_PACING.easeAt + (random() * 2 - 1) * RIVAL_PACING.easeWobble) easing = true;

  if (easing) {
    return { ...rival, easing, status: 'pushing', tension: Math.max(0, rival.tension - RIVAL_PACING.easePerTick) };
  }

  const length = rival.currentLength + rival.pushSpeed * RIVAL_PACING.tickSec * (0.8 + random() * 0.4);
  const weight = length * 12 * meal.bonusWeightMult;
  const tension = rival.tension + RIVAL_PACING.strainPerTick * meal.tensionRiseMult * (1 + length / 35);

  if (length >= rival.tensileLimit || tension >= 100) {
    return {
      ...rival,
      easing,
      tension,
      status: 'snapped',
      currentLength: Number((length * 0.35).toFixed(1)),
      currentWeight: Number((weight * 0.35).toFixed(1)),
      dialogue: 'Darn it! Lost my continuous piece!',
      score: Math.round(length * 5)
    };
  }
  if (length >= rival.targetLength) {
    return {
      ...rival,
      easing,
      tension,
      status: 'snipped',
      currentLength: Number(length.toFixed(1)),
      currentWeight: Number(weight.toFixed(1)),
      dialogue: `Snipped clean at ${length.toFixed(1)} cm!`,
      score: Math.round(length * 20 + weight * 0.9 + 120)
    };
  }
  return { ...rival, easing, status: 'pushing', currentLength: length, currentWeight: weight, tension };
}

/** Plays out the rest of a rival's bout at once, for when the player is done first. */
export function finishRival(rival: Competitor): Competitor {
  let next = rival;
  for (let tick = 0; tick < 4000 && !isRivalDone(next); tick++) next = stepRival(next);
  return next;
}
