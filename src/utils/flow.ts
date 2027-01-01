import { GameState } from '../types/game';
import { TOURNAMENT_LADDER_NODES } from './gameData';

// The conveyor: Door -> Who -> Eat -> Where -> Shit.

/** Where the Eat screen was opened from, which decides where Back and Confirm go. */
export type DietReturn = 'conveyor' | 'match' | 'ladder' | 'scorecard-settled';
export type BoutExit = 'next' | 'rematch' | 'loadout';

const STEP_ORDER: Partial<Record<GameState, number>> = {
  LANDING: 0,
  CHARACTER_SELECT: 1,
  SELECT_DIET: 2,
  TOURNAMENT_LADDER: 3,
  PLAYING: 4,
  ROUND_SUMMARY: 4,
  TOURNAMENT_WIN: 5
};
export const stepOrder = (state: GameState): number => STEP_ORDER[state] ?? 0;

export const STEP_LABELS: Partial<Record<GameState, string>> = {
  LANDING: 'Door',
  CHARACTER_SELECT: 'Who',
  SELECT_DIET: 'Eat',
  TOURNAMENT_LADDER: 'Where',
  PLAYING: 'Shit'
};

/** Back from Who. */
export const whoBackTarget = (from: DietReturn): GameState =>
  from === 'match' ? 'PLAYING' : from === 'conveyor' ? 'LANDING' : 'TOURNAMENT_LADDER';

/** Back from Eat. */
export const eatBackTarget = (from: DietReturn): GameState =>
  from === 'match' ? 'PLAYING' : from === 'conveyor' ? 'CHARACTER_SELECT' : 'TOURNAMENT_LADDER';

/** Only real steps go in the browser history, so Back never lands in a finished bout. */
export const belongsInHistory = (state: GameState, dietReturn: DietReturn): boolean =>
  state === 'SELECT_DIET' && dietReturn === 'match'
    ? false
    : state === 'LANDING' ||
      state === 'CHARACTER_SELECT' ||
      state === 'SELECT_DIET' ||
      state === 'TOURNAMENT_LADDER';

export const safeHistoryTarget = (state: unknown): GameState => {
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
};

/** The stops you can fight at next. Golden ones only exist while NGX is live. */
export const openStops = (defeatedNodeIds: string[], ngxActive: boolean): string[] => {
  const lastId = defeatedNodeIds[defeatedNodeIds.length - 1];
  const ids = lastId
    ? TOURNAMENT_LADDER_NODES.find((n) => n.id === lastId)?.nextIds ?? []
    : TOURNAMENT_LADDER_NODES.filter((n) => n.tier === 0).map((n) => n.id);
  return ids.filter((id) => {
    const node = TOURNAMENT_LADDER_NODES.find((n) => n.id === id);
    return node && (ngxActive || !node.ngxOnly);
  });
};

/** What the climb looks like after the judges are done, whichever button was pressed. */
export const settleBout = (bout: {
  won: boolean;
  isBoss: boolean;
  nodeId: string;
  nextIds: string[];
  defeatedNodeIds: string[];
  firstNodeId: string;
  exit: BoutExit;
}) => {
  const tournamentWin = bout.won && (bout.isBoss || bout.nextIds.length === 0);
  let defeatedNodeIds = bout.defeatedNodeIds;
  let selectedNodeId: string | null = null;

  if (tournamentWin) {
    defeatedNodeIds = [];
    selectedNodeId = bout.firstNodeId;
  } else if (bout.won) {
    defeatedNodeIds = defeatedNodeIds.includes(bout.nodeId) ? defeatedNodeIds : [...defeatedNodeIds, bout.nodeId];
    selectedNodeId = bout.nextIds[0] ?? null;
  }

  const destination: GameState | 'REMATCH' =
    bout.exit === 'rematch'
      ? 'REMATCH'
      : bout.exit === 'loadout'
      ? 'SELECT_DIET'
      : tournamentWin
      ? 'TOURNAMENT_WIN'
      : 'TOURNAMENT_LADDER';

  return { defeatedNodeIds, selectedNodeId, tournamentWin, destination };
};
