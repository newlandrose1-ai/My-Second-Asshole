import { ComposedMealProfile, JudgesEvaluationResult, LadderNode, PlayerSkin, SnipRecord } from '../types/game';
import { NGX_PREVIEW_BUILD, loadNgxOwned, saveNgxOwned } from './ngx';
import { loadPortraitWins, savePortraitWins } from './saveData';

// Portrait is the player's account on thefineline.io. The game asks it one question
// (do they own NGX?) and sends it one thing (how the bout went). Signing in and paying
// both happen over there, never in here. If the site is down, the game plays on.
//
// The server side is portrait-api in the thefineline-site repo.

export const PORTRAIT_URL = 'https://thefineline.io/portrait';
const API = 'https://thefineline.io/api';
const PATIENCE_MS = 4000;

const ask = (path: string, options: RequestInit = {}): Promise<Response> => {
  const giveUp = new AbortController();
  const timer = window.setTimeout(() => giveUp.abort(), PATIENCE_MS);
  return fetch(API + path, { ...options, credentials: 'include', signal: giveUp.signal }).finally(() =>
    window.clearTimeout(timer)
  );
};

// ---- The pass ----
let latestCheck = 0;

/** Ask Portrait about the pass. No clear answer: go by what this device last heard. */
export const checkNgxOwned = async (): Promise<boolean> => {
  if (NGX_PREVIEW_BUILD) return true;
  const thisCheck = ++latestCheck;
  try {
    const reply = await ask('/entitlement');
    if (!reply.ok) return loadNgxOwned();
    const answer = await reply.json();
    // A newer check has gone out since. Leave it to that one.
    if (thisCheck !== latestCheck || typeof answer?.signedIn !== 'boolean') return loadNgxOwned();
    const owned = Boolean(answer.signedIn && answer.ngx);
    saveNgxOwned(owned);
    return owned;
  } catch {
    return loadNgxOwned();
  }
};

// ---- Records ----
export type PortraitSync = 'saving' | 'saved' | 'signed-out' | 'error';

export interface FinishedBout {
  evaluation: JudgesEvaluationResult;
  node: LadderNode;
  record: SnipRecord;
  fighter: PlayerSkin;
  meal: ComposedMealProfile;
}

/** The card on the player's Portrait. NGX extras are taken back out so every card compares fairly. */
const buildBestCard = ({ evaluation, node, record, fighter, meal }: FinishedBout) => ({
  totalScore: Math.round((evaluation.totalScore / evaluation.maxTotal) * 30),
  maxTotal: 30,
  points: evaluation.goldenBowl ? Math.round(record.totalPoints / 1.1) : record.totalPoints,
  lengthCm: evaluation.playerLengthCm,
  weightGrams: evaluation.playerWeightGrams,
  qualityScore: evaluation.playerQualityScore,
  character: fighter.name,
  characterId: fighter.id,
  location: node.toiletStopName || node.arenaName,
  opponent: evaluation.opponentName,
  mode: 'Tournament',
  date: new Date(record.timestamp ?? Date.now()).toISOString().slice(0, 10),
  won: evaluation.won,
  golden: evaluation.goldenBowl,
  alienJudges: evaluation.judges.some((judge) => judge.isGuest),
  meal: { main: meal.main.name, drink: meal.drink.name, side: meal.side.name, diet: meal.name },
  judges: evaluation.judges.map(({ name, title, criterion, score, glyphScore, isGuest, alienVariant }) => ({
    name,
    title,
    criterion,
    score,
    glyphScore,
    isGuest,
    alien: alienVariant !== undefined
  }))
});

/** Send a finished bout to Portrait. The server only ever keeps the best of each number. */
export const saveBoutToPortrait = async (bout: FinishedBout): Promise<PortraitSync> => {
  // Wins wait on this device until a save goes through. Count this one before sending,
  // so closing the tab mid-save can't lose it.
  const { saved, waiting: before } = loadPortraitWins();
  const waiting = before + (bout.evaluation.won ? 1 : 0);
  savePortraitWins({ saved, waiting });

  const card = buildBestCard(bout);
  try {
    const reply = await ask('/records', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        game: 'My Second Asshole',
        records: {
          msaBestScore: card.totalScore,
          msaLongestCm: card.lengthCm,
          msaWins: saved + waiting
        },
        cards: { msaBest: card }
      })
    });
    if (reply.ok) {
      savePortraitWins({ saved: saved + waiting, waiting: 0 });
      return 'saved';
    }
    return reply.status === 401 ? 'signed-out' : 'error';
  } catch {
    return 'error';
  }
};
