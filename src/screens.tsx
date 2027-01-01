import { PageLoading } from './components/PageBoundary';
import { importWithRetry, lazyWithRetry } from './utils/lazyWithRetry';

// Each screen downloads on its own, so the door opens fast on a phone. The load* functions let the
// app fetch the next likely screen while the player is still looking at this one.
export const loadCharacterSelect = () => importWithRetry(() => import('./components/CharacterSelectList'));
export const loadDietSelector = () => importWithRetry(() => import('./components/DietSelector'));
export const loadTournamentLadder = () => importWithRetry(() => import('./components/TournamentLadder'));
export const loadPoopLogCanvas = () => importWithRetry(() => import('./components/PoopLogCanvas'));
export const loadStrainControlPanel = () => importWithRetry(() => import('./components/StrainControlPanel'));
export const loadScoreRevealCard = () => importWithRetry(() => import('./components/ScoreRevealCardModal'));
export const loadJudgesScorecard = () => importWithRetry(() => import('./components/JudgesScorecardModal'));
export const loadMedalCeremony = () => importWithRetry(() => import('./components/MedalCeremony'));
export const loadSpecimenInspect = () => importWithRetry(() => import('./components/SpecimenInspectModal'));

export const CharacterSelectList = lazyWithRetry(() =>
  loadCharacterSelect().then((m) => ({ default: m.CharacterSelectList }))
);
export const DietSelector = lazyWithRetry(() =>
  loadDietSelector().then((m) => ({ default: m.DietSelector }))
);
export const TournamentLadder = lazyWithRetry(() =>
  loadTournamentLadder().then((m) => ({ default: m.TournamentLadder }))
);
export const PoopLogCanvas = lazyWithRetry(() =>
  loadPoopLogCanvas().then((m) => ({ default: m.PoopLogCanvas }))
);
export const StrainControlPanel = lazyWithRetry(() =>
  loadStrainControlPanel().then((m) => ({ default: m.StrainControlPanel }))
);
export const ScoreRevealCardModal = lazyWithRetry(() =>
  loadScoreRevealCard().then((m) => ({ default: m.ScoreRevealCardModal }))
);
export const JudgesScorecardModal = lazyWithRetry(() =>
  loadJudgesScorecard().then((m) => ({ default: m.JudgesScorecardModal }))
);
export const MedalCeremony = lazyWithRetry(() =>
  loadMedalCeremony().then((m) => ({ default: m.MedalCeremony }))
);
export const HowToPlayModal = lazyWithRetry(() =>
  importWithRetry(() => import('./components/HowToPlayModal')).then((m) => ({ default: m.HowToPlayModal }))
);
export const HallOfFameModal = lazyWithRetry(() =>
  importWithRetry(() => import('./components/HallOfFameModal')).then((m) => ({ default: m.HallOfFameModal }))
);
export const SpecimenInspectModal = lazyWithRetry(() =>
  loadSpecimenInspect().then((m) => ({ default: m.SpecimenInspectModal }))
);

export const ScreenLoading = () => (
  <div className="w-full min-h-[320px] flex items-center justify-center">
    <PageLoading />
  </div>
);

export const ModalLoading = () => (
  <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
    <PageLoading />
  </div>
);

export const PanelLoading = () => (
  <div className="w-full min-h-[200px] flex items-center justify-center">
    <PageLoading />
  </div>
);

export const StallLoading = () => (
  <div className="absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-[#c9973f] bg-[#f3e9d2]">
    <PageLoading />
  </div>
);
