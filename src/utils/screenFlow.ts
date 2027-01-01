import type { GameState } from '../types/game';

// The climb runs Door > Who > Eat > Where > Shit.

// Why the Eat screen was opened, which decides where its Back button goes.
export type MealReturnTo = 'conveyor' | 'match' | 'ladder' | 'scorecard-settled';

export function mealBackState(returnTo: MealReturnTo): GameState {
  switch (returnTo) {
    case 'match':
      return 'PLAYING';
    case 'conveyor':
      return 'CHARACTER_SELECT';
    case 'ladder':
    case 'scorecard-settled':
      return 'TOURNAMENT_LADDER';
  }
}

export function mealBackLabel(returnTo: MealReturnTo): string {
  switch (returnTo) {
    case 'match':
      return 'Shit';
    case 'conveyor':
      return 'Who';
    case 'ladder':
    case 'scorecard-settled':
      return 'Where';
  }
}

export function whoBackState(returnTo: MealReturnTo): GameState {
  switch (returnTo) {
    case 'match':
      return 'PLAYING';
    case 'ladder':
    case 'scorecard-settled':
      return 'TOURNAMENT_LADDER';
    case 'conveyor':
      return 'LANDING';
  }
}

export const SCREEN_LABELS: Partial<Record<GameState, string>> = {
  LANDING: 'Door',
  CHARACTER_SELECT: 'Who',
  SELECT_DIET: 'Eat',
  TOURNAMENT_LADDER: 'Where',
  PLAYING: 'Shit'
};

// Used to work out whether a screen should slide in forwards or backwards.
export function screenOrder(state: GameState): number {
  switch (state) {
    case 'LANDING':
      return 0;
    case 'CHARACTER_SELECT':
      return 1;
    case 'SELECT_DIET':
      return 2;
    case 'TOURNAMENT_LADDER':
      return 3;
    case 'PLAYING':
    case 'ROUND_SUMMARY':
      return 4;
    case 'TOURNAMENT_WIN':
      return 5;
    default:
      return 0;
  }
}

// Browser Back never drops the player into the middle of a bout or an old result.
export function screenForHistoryEntry(state: GameState | undefined): GameState {
  switch (state) {
    case 'LANDING':
    case 'CHARACTER_SELECT':
    case 'SELECT_DIET':
    case 'TOURNAMENT_LADDER':
      return state;
    case 'PLAYING':
    case 'ROUND_SUMMARY':
    case 'TOURNAMENT_WIN':
      return 'TOURNAMENT_LADDER';
    default:
      return 'LANDING';
  }
}

export function belongsInHistory(state: GameState, returnTo: MealReturnTo): boolean {
  if (state === 'SELECT_DIET' && returnTo === 'match') return false;
  return (
    state === 'LANDING' ||
    state === 'CHARACTER_SELECT' ||
    state === 'SELECT_DIET' ||
    state === 'TOURNAMENT_LADDER'
  );
}

export type BoutExit = 'next' | 'rematch' | 'loadout';

export interface BoutOutcome {
  defeatedNodeIds: string[];
  selectedNodeId: string | null;
  tournamentWin: boolean;
  destination: 'REMATCH' | 'SELECT_DIET' | 'TOURNAMENT_WIN' | 'TOURNAMENT_LADDER';
  dietReturnTo: MealReturnTo | null;
}

// A bout's result is banked the same way whichever button the player leaves the scorecard with.
export function resolveBoutExit(bout: {
  won: boolean;
  isBoss: boolean;
  nodeId: string;
  nextIds: string[];
  defeatedNodeIds: string[];
  firstNodeId: string;
  exit: BoutExit;
}): BoutOutcome {
  const { won, isBoss, nodeId, nextIds, defeatedNodeIds, firstNodeId, exit } = bout;
  const tournamentWin = won && (isBoss || nextIds.length === 0);
  let defeated = defeatedNodeIds;
  let selectedNodeId: string | null = null;
  if (tournamentWin) {
    defeated = [];
    selectedNodeId = firstNodeId;
  } else if (won) {
    defeated = defeatedNodeIds.includes(nodeId) ? defeatedNodeIds : [...defeatedNodeIds, nodeId];
    selectedNodeId = nextIds[0] ?? null;
  }
  const settled = { defeatedNodeIds: defeated, selectedNodeId, tournamentWin };
  if (exit === 'rematch') return { ...settled, destination: 'REMATCH', dietReturnTo: null };
  if (exit === 'loadout') {
    return { ...settled, destination: 'SELECT_DIET', dietReturnTo: 'scorecard-settled' };
  }
  return {
    ...settled,
    destination: tournamentWin ? 'TOURNAMENT_WIN' : 'TOURNAMENT_LADDER',
    dietReturnTo: null
  };
}
