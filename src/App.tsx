import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  RotateCcw,
  AlertTriangle,
  Target,
  ArrowLeft,
  Volume2 as Volume2Icon,
  VolumeX as VolumeXIcon
} from 'lucide-react';
import type {
  GameMode,
  GameState,
  PoopExpression,
  PoopQualityTier,
  Competitor,
  MealSelection,
  PlayerSkinId,
  SnipRecord,
  LadderNode,
  JudgesEvaluationResult
} from './types/game';
import {
  ALL_COMPETITORS,
  TOURNAMENT_LADDER_NODES,
  QUALITY_TIERS,
  getQualityTier,
  getGoldenScoreThreshold,
  composeMealProfile,
  loadSavedMealSelection,
  saveMealSelection,
  getPlayerSkin,
  loadSavedPlayerSkin,
  savePlayerSkin
} from './utils/gameData';
import { sounds, triggerHaptic } from './utils/audio';
import { getAssProfile, composeEffectiveGameplayStats } from './utils/assEngine';
import { evaluateChampionBoutWithJudges, rollGuestJudgeCount } from './utils/judgesScoring';
import {
  checkNgxOwned,
  NGX_PREVIEW_BUILD,
  isNgxActive,
  isNgxOwnedCached,
  isNgxSwitchedOn,
  saveNgxSwitch,
  savePortraitRecords,
  type PortraitSaveStatus
} from './utils/portrait';
import { clearStashedPicks, hasNgxPicks, loadStashedPicks, resolvePicksForNgx } from './utils/ngxPicks';
import { ROSTER_CARDS } from './utils/rosterCards';
import {
  loadSavedAchievements,
  loadSavedCount,
  loadSavedDefeatedNodeIds,
  loadSavedRecords,
  loadSavedSelectedNodeId
} from './utils/saves';
import {
  SCREEN_LABELS,
  belongsInHistory,
  mealBackLabel,
  mealBackState,
  resolveBoutExit,
  screenForHistoryEntry,
  screenOrder,
  whoBackState,
  type BoutExit,
  type MealReturnTo
} from './utils/screenFlow';
import {
  CharacterSelectList,
  DietSelector,
  HallOfFameModal,
  HowToPlayModal,
  JudgesScorecardModal,
  MedalCeremony,
  ModalLoading,
  PanelLoading,
  PoopLogCanvas,
  ScoreRevealCardModal,
  ScreenLoading,
  SpecimenInspectModal,
  StallLoading,
  StrainControlPanel,
  TournamentLadder,
  loadCharacterSelect,
  loadDietSelector,
  loadJudgesScorecard,
  loadMedalCeremony,
  loadPoopLogCanvas,
  loadScoreRevealCard,
  loadSpecimenInspect,
  loadStrainControlPanel,
  loadTournamentLadder
} from './screens';
import { PageBoundary } from './components/PageBoundary';
import { TopNavBar } from './components/TopNavBar';
import { BottomNavBar } from './components/BottomNavBar';
import { CourtCrowd } from './components/CourtCrowd';
import { CompetitorStallCard } from './components/CompetitorStallCard';
import { LaunchSplashScreen } from './components/LaunchSplashScreen';
import type { LastBoutBanner } from './components/TournamentLadder';
import type { CeremonyDetails } from './components/MedalCeremony';
import {
  CrownGoldIcon,
  TrophyPlungerIcon,
  MealComponentIcon,
  PlayerSkinAvatar,
  RivalAvatar
} from './components/GameIcons';
import { MallRestroomBackdrop } from './components/MallRestroomBackdrop';

interface PendingJudgeBout {
  evaluation: JudgesEvaluationResult;
  node: LadderNode;
  record: SnipRecord;
  opponent: Competitor;
}

const generatePrecisionTarget = () => Number((16 + Math.random() * 20).toFixed(1));

const getPrecisionAccuracyBonus = (errCm: number): number => {
  if (errCm <= 0.3) return 1200;
  if (errCm <= 0.8) return 850;
  if (errCm <= 1.8) return 550;
  if (errCm <= 3.5) return 260;
  return 0;
};

// Pushing grows the log. Farting mostly lets the strain off and adds a little length.
const PUSH_GROWTH_CM_PER_SEC = 2.6;
const FART_GROWTH_CM_PER_SEC = 1.6;

export default function App() {
  // Game Navigation & State (Launch Splash -> Main Menu -> Active Stall / Circuit Map / Precision / Meal & Skin)
  const [gameState, setGameState] = useState<GameState>('LANDING');
  const [ngxOwned, setNgxOwned] = useState(() => isNgxOwnedCached());
  const [ngxOn, setNgxOn] = useState(() => isNgxSwitchedOn());
  const ngxActive = ngxOwned && ngxOn;
  const ngxVersion = (ngxOwned ? 2 : 0) + +!!ngxOn;
  // Re-check NGX ownership when the player comes back, e.g. after buying it on the Portrait page
  useEffect(() => {
    const recheck = () => {
      checkNgxOwned().then((owned) => setNgxOwned(owned));
    };
    recheck();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        recheck();
      }
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);
  const [startCountdown, setStartCountdown] = useState(0);
  const [hasPlayed, setHasPlayed] = useState(() => {
    try {
      return localStorage.getItem('msa_has_played') === '1';
    } catch {
      return false;
    }
  });
  const [newClimbFlag, setNewClimbFlag] = useState(() => {
    try {
      return localStorage.getItem('msa_new_climb') === '1';
    } catch {
      return false;
    }
  });
  const [gameMode, setGameMode] = useState<GameMode>('TOURNAMENT');
  const [defeatedLadderNodeIds, setDefeatedLadderNodeIds] = useState(loadSavedDefeatedNodeIds);
  const [selectedLadderNodeId, setSelectedLadderNodeId] = useState(loadSavedSelectedNodeId);
  useEffect(() => {
    try {
      localStorage.setItem('msa_ladder_defeated', JSON.stringify(defeatedLadderNodeIds));
    } catch {
      // ignore
    }
  }, [defeatedLadderNodeIds]);
  useEffect(() => {
    try {
      localStorage.setItem('msa_ladder_selected', selectedLadderNodeId);
    } catch {
      // ignore
    }
  }, [selectedLadderNodeId]);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem('msa_sound_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const [showHelp, setShowHelp] = useState(false);
  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [showInspectModal, setShowInspectModal] = useState(false);
  const [helpOpened, setHelpOpened] = useState(false);
  const [hallOpened, setHallOpened] = useState(false);
  const [inspectOpened, setInspectOpened] = useState(false);
  const [judgesOpened, setJudgesOpened] = useState(false);
  const [initialPicks] = useState(() =>
    resolvePicksForNgx(isNgxActive(), loadSavedPlayerSkin(), loadSavedMealSelection())
  );
  // Player Profile IS their Character Skin + 3-part Meal (Main + Drink + Side)
  const [playerSkinId, setPlayerSkinId] = useState(initialPicks.skinId);
  const activePlayerSkin = useMemo(() => getPlayerSkin(playerSkinId), [playerSkinId]);
  const handleSelectPlayerSkin = useCallback((nextSkinId: PlayerSkinId) => {
    clearStashedPicks();
    sounds.playClick();
    setPlayerSkinId(nextSkinId);
    savePlayerSkin(nextSkinId);
  }, []);
  const [mealSelection, setMealSelection] = useState(initialPicks.meal);
  const playerSkinIdRef = useRef(playerSkinId);
  playerSkinIdRef.current = playerSkinId;
  const mealSelectionRef = useRef(mealSelection);
  mealSelectionRef.current = mealSelection;
  const selectedDiet = useMemo(() => composeMealProfile(mealSelection), [mealSelection]);
  const activeAssProfile = useMemo(() => getAssProfile(playerSkinId), [playerSkinId]);
  const effectiveStats = useMemo(
    () => composeEffectiveGameplayStats(selectedDiet, playerSkinId),
    [selectedDiet, playerSkinId]
  );
  const [mealReturnTo, setMealReturnTo] = useState<MealReturnTo>('conveyor');
  const [focusedCourse, setFocusedCourse] = useState<'side' | 'main' | 'drink'>('side');
  const [scoutedNodeId, setScoutedNodeId] = useState<string | null>(null);
  const [ladderNotice, setLadderNotice] = useState<string | null>(null);
  const [slideDirection, setSlideDirection] = useState<'forward' | 'back'>('forward');
  const [previousGameState, setPreviousGameState] = useState<GameState>('LANDING');
  const nextSlideRef = useRef<'forward' | 'back' | null>(null);
  const [whoBackTarget, setWhoBackTarget] = useState<GameState | null>(null);
  const goBackTo = useCallback((next: GameState) => {
    nextSlideRef.current = 'back';
    setSlideDirection('back');
    setGameState(next);
  }, []);
  const handleUpdateMealSelection = useCallback((next: MealSelection) => {
    clearStashedPicks();
    sounds.playClick();
    setMealSelection(next);
    saveMealSelection(next);
  }, []);
  const handleOpenMealProfile = useCallback(
    (stepOrEvent?: unknown) => {
      sounds.playPlonkTransition(0.68);
      if (stepOrEvent === 'skin') {
        setGameState('CHARACTER_SELECT');
      } else {
        if (gameState === 'PLAYING') {
          setMealReturnTo('match');
        } else if (gameState !== 'SELECT_DIET' && gameState !== 'CHARACTER_SELECT') {
          setMealReturnTo('conveyor');
        }
        setGameState('SELECT_DIET');
      }
    },
    [gameState]
  );
  // Player Poop Physics State
  const [lengthCm, setLengthCm] = useState(0);
  const [weightGrams, setWeightGrams] = useState(0);
  const [tension, setTension] = useState(0);
  const [isPushing, setIsPushing] = useState(false);
  const [isFarting, setIsFarting] = useState(false);
  const [isSnipping, setIsSnipping] = useState(false);
  const [isSnapped, setIsSnapped] = useState(false);
  const [cleanCut, setCleanCut] = useState(false);
  const [expression, setExpression] = useState<PoopExpression>('curious');
  // Smack Bum Risk-Reward State
  const [smackCount, setSmackCount] = useState(0);
  const [smackBonusTotal, setSmackBonusTotal] = useState(0);
  const [lastSmackTimestamp, setLastSmackTimestamp] = useState(0);
  const [lastSmackSide, setLastSmackSide] = useState<'left' | 'right'>('right');
  const [lastSmackBonus, setLastSmackBonus] = useState(0);
  const [lastShartTimestamp, setLastShartTimestamp] = useState(0);
  const [droppedEarly, setDroppedEarly] = useState(false);
  const isFartingRef = useRef(false);
  const lastShartAtRef = useRef(0);
  const spaceHeldRef = useRef(false);
  const fartKeyHeldRef = useRef(false);
  // Interactive Flush, Inspection Camera & Vortex States
  const [isFlushing, setIsFlushing] = useState(false);
  const [awaitingFlush, setAwaitingFlush] = useState(false);
  const [inspectZoom, setInspectZoom] = useState(1.35);
  const [showRuler, setShowRuler] = useState(true);
  // Poop Quality Meter & Emotiveness State
  const [qualityScore, setQualityScore] = useState(35);
  const qualityTier = getQualityTier(qualityScore);
  const prevQualityTierRef = useRef(qualityTier);
  const [emotionsHistory, setEmotionsHistory] = useState<PoopExpression[]>(['curious']);
  const fartVentAccumRef = useRef(0);
  const lastStrainPulseAtRef = useRef(0);
  const [unlockedAchievementIds, setUnlockedAchievementIds] = useState(loadSavedAchievements);
  const saveAchievements = useCallback((newIds: string[]) => {
    if (newIds.length) {
      setUnlockedAchievementIds((prev) => {
        const merged = Array.from(new Set([...prev, ...newIds]));
        try {
          localStorage.setItem('msa_achievements', JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      });
    }
  }, []);
  // Quality Tier Up Audio Fanfare
  useEffect(() => {
    if (gameState === 'PLAYING' && qualityTier !== prevQualityTierRef.current) {
      const tierLevels: Record<PoopQualityTier, number> = {
        coarse: 0,
        smooth: 1,
        artisanal: 2,
        sentient: 3,
        transcendent: 4
      };
      const prevLvl = tierLevels[prevQualityTierRef.current] ?? 0;
      const currLvl = tierLevels[qualityTier] ?? 0;
      if (currLvl > prevLvl) {
        if (qualityTier === 'transcendent') {
          sounds.playTranscendentChoir();
        } else {
          sounds.playQualityTierUp(currLvl);
        }
      }
      prevQualityTierRef.current = qualityTier;
    }
  }, [qualityTier, gameState]);
  // Precision Target for Precision Snip Mode
  const [precisionTargetCm, setPrecisionTargetCm] = useState(26);
  // Competitors in current stage
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  // Round Results & Records
  const [lastSnipRecord, setLastSnipRecord] = useState<SnipRecord | null>(null);
  const [lastBoutBanner, setLastBoutBanner] = useState<LastBoutBanner | null>(null);
  const [pendingJudgeBout, setPendingJudgeBout] = useState<PendingJudgeBout | null>(null);
  const lastSnipRecordRef = useRef<SnipRecord | null>(null);
  const competitorsRef = useRef<Competitor[]>([]);
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  useEffect(() => {
    competitorsRef.current = competitors;
  }, [competitors]);
  const [bestRecords, setBestRecords] = useState(loadSavedRecords);
  const [tournamentsWon, setTournamentsWon] = useState(() => loadSavedCount('msa_trophies'));
  const availableLadderNodeIds = (
    defeatedLadderNodeIds.length === 0
      ? TOURNAMENT_LADDER_NODES.filter((n) => n.tier === 0).map((n) => n.id)
      : (TOURNAMENT_LADDER_NODES.find((n) => n.id === defeatedLadderNodeIds[defeatedLadderNodeIds.length - 1])
          ?.nextIds ?? [])
  ).filter((id) => {
    const node = TOURNAMENT_LADDER_NODES.find((n) => n.id === id);
    return node && !(node.ngxOnly && !ngxActive);
  });
  const activeLadderNode =
    TOURNAMENT_LADDER_NODES.find(
      (n) => n.id === selectedLadderNodeId && availableLadderNodeIds.includes(n.id)
    ) ||
    TOURNAMENT_LADDER_NODES.find((n) => availableLadderNodeIds.includes(n.id)) ||
    TOURNAMENT_LADDER_NODES[0];
  const activeLadderNodeRef = useRef(activeLadderNode);
  activeLadderNodeRef.current = activeLadderNode;
  const climbComplete = availableLadderNodeIds.length === 0 && defeatedLadderNodeIds.length > 0;
  const savedLadderNode = TOURNAMENT_LADDER_NODES.find((n) => n.id === selectedLadderNodeId);
  const ladderStatusNotice = climbComplete
    ? 'Climb complete — start a new climb from Who.'
    : savedLadderNode?.ngxOnly && !ngxActive
      ? `◆ NGX is off — ${savedLadderNode.shortStopLabel} is locked, so you are routed to ${activeLadderNode.shortStopLabel}. Turn NGX on at the Door for the golden stop.`
      : null;
  const isNewClimb = newClimbFlag || climbComplete;
  useEffect(() => {
    // Quietly fetch the next likely screen, unless the player is on data saver or 2G.
    const loaders: Array<() => Promise<unknown>> =
      gameState === 'LANDING'
        ? [hasPlayed && !isNewClimb ? loadTournamentLadder : loadCharacterSelect]
        : gameState === 'CHARACTER_SELECT'
          ? [loadDietSelector]
          : gameState === 'SELECT_DIET'
            ? [loadTournamentLadder, loadSpecimenInspect]
            : gameState === 'TOURNAMENT_LADDER'
              ? [loadPoopLogCanvas, loadStrainControlPanel]
              : gameState === 'PLAYING'
                ? [loadJudgesScorecard, loadScoreRevealCard, ...(activeLadderNode.isBoss ? [loadMedalCeremony] : [])]
                : [];
    if (!loaders.length) return;
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    if (connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))) return;
    const preload = () => {
      loaders.forEach((load) => {
        load().catch(() => {});
      });
    };
    if (typeof window.requestIdleCallback == 'function') {
      const idle = window.requestIdleCallback(preload, {
        timeout: 2000
      });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(preload, 300);
    return () => window.clearTimeout(timer);
  }, [gameState, hasPlayed, isNewClimb, activeLadderNode.isBoss]);
  // The node and NGX state are fixed when a bout starts, so nothing can change mid-bout
  const activeBoutRef = useRef<{ ngxActive: boolean; node: LadderNode } | null>(null);
  const timerGenerationRef = useRef(0);
  const matchTimersRef = useRef<number[]>([]);
  const clearMatchTimers = useCallback(() => {
    timerGenerationRef.current += 1;
    matchTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    matchTimersRef.current = [];
  }, []);
  // Timers that die with the bout, so a late one can't fire on another screen
  const setMatchTimeout = useCallback((run: () => void, ms: number) => {
    const generation = timerGenerationRef.current;
    const timer = window.setTimeout(() => {
      if (timerGenerationRef.current === generation) {
        run();
      }
    }, ms);
    matchTimersRef.current.push(timer);
  }, []);
  useEffect(() => clearMatchTimers, [clearMatchTimers]);
  const boutInProgress =
    gameState === 'PLAYING' ||
    (mealReturnTo === 'match' && (gameState === 'SELECT_DIET' || gameState === 'CHARACTER_SELECT'));
  const boutNode = boutInProgress && activeBoutRef.current ? activeBoutRef.current.node : activeLadderNode;
  const boutNgxActive = boutInProgress && activeBoutRef.current ? activeBoutRef.current.ngxActive : ngxActive;
  const activeOpponent = ALL_COMPETITORS[boutNode.competitorId];
  const waterDepth = gameMode === 'PRECISION_SNIP' ? 52 : boutNode.waterDepthCm;
  const waterRemaining = waterDepth - lengthCm;
  // One low warning as the log passes 8 cm and then 4 cm from the water, with a buzz
  const waterWarnRef = useRef(0);
  useEffect(() => {
    if (gameState !== 'PLAYING' || isSnapped || isSnipping || lengthCm < 0.5) {
      if (lengthCm < 0.5) waterWarnRef.current = 0;
      return;
    }
    const band = waterRemaining <= 4 ? 2 : waterRemaining <= 8 ? 1 : 0;
    if (band > waterWarnRef.current) {
      sounds.playWaterWarning(band);
      triggerHaptic(band === 2 ? [40, 40, 40] : [40]);
    }
    waterWarnRef.current = band;
  }, [gameState, isSnapped, isSnipping, lengthCm, waterRemaining]);
  const goldenScoreThreshold = getGoldenScoreThreshold(gameMode, bestRecords);
  // Golden bowl stops (NGX) pay 10% extra points
  const goldenBowlMult = gameMode === 'TOURNAMENT' && boutNode.goldenToilet ? 1.1 : 1;
  useEffect(() => {
    sounds.setEnabled(soundEnabled);
    try {
      localStorage.setItem('msa_sound_enabled', soundEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [soundEnabled]);
  // Sound toggle sync (including background mall/toilet ambience)
  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev);
  }, []);
  const resetNgxPicks = useCallback((active: boolean) => {
    const picks = resolvePicksForNgx(active, playerSkinIdRef.current, mealSelectionRef.current);
    if (picks.reset) {
      setPlayerSkinId(picks.skinId);
      setMealSelection(picks.meal);
    }
    return picks.reset;
  }, []);
  const restoreNgxPicks = useCallback(() => {
    const stashed = loadStashedPicks();
    return stashed
      ? (clearStashedPicks(),
        setPlayerSkinId(stashed.skinId),
        savePlayerSkin(stashed.skinId),
        setMealSelection(stashed.meal),
        saveMealSelection(stashed.meal),
        true)
      : false;
  }, []);
  useEffect(() => {
    if (!boutInProgress) {
      if (ngxActive) {
        restoreNgxPicks();
      } else {
        resetNgxPicks(false);
      }
    }
  }, [ngxActive, boutInProgress, resetNgxPicks, restoreNgxPicks]);
  // Golden stops lock when NGX goes off, so move the player to a base stop and tell them
  useEffect(() => {
    if (ngxActive || boutInProgress) return;
    const scouted = TOURNAMENT_LADDER_NODES.find((n) => n.id === scoutedNodeId);
    const selected = TOURNAMENT_LADDER_NODES.find((n) => n.id === selectedLadderNodeId);
    if (scouted?.ngxOnly || selected?.ngxOnly) {
      setScoutedNodeId(activeLadderNode.id);
      setSelectedLadderNodeId(activeLadderNode.id);
      setLadderNotice('NGX OFF — golden stops locked');
      const timer = window.setTimeout(() => setLadderNotice(null), 4000);
      return () => window.clearTimeout(timer);
    }
  }, [ngxActive, boutInProgress, scoutedNodeId, selectedLadderNodeId]);
  const handleToggleNgx = useCallback(() => {
    if (
      boutInProgress ||
      (ngxOn &&
        hasNgxPicks(playerSkinIdRef.current, mealSelectionRef.current) &&
        !window.confirm('NGX off — Nurse Brenda and NGX meal go back to defaults?'))
    )
      return;
    const next = !ngxOn;
    saveNgxSwitch(next);
    setNgxOn(next);
    if (!next) {
      resetNgxPicks(false);
    }
    sounds.playClick();
  }, [boutInProgress, ngxOn, resetNgxPicks]);
  // Unlock background ambience seamlessly on the first user interaction
  useEffect(() => {
    const handleUnlock = () => {
      if (soundEnabled) {
        sounds.unlockAndStartAmbience();
      }
    };
    window.addEventListener('pointerdown', handleUnlock, {
      passive: true
    });
    window.addEventListener('keydown', handleUnlock, {
      passive: true
    });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [soundEnabled]);
  // Subtly shift mall / food-court / public-toilet room balance & character ambient world per screen
  useEffect(() => {
    if (gameState === 'PLAYING') {
      sounds.setAmbienceContext('toilet', playerSkinId);
    } else if (gameState === 'SELECT_DIET' || gameState === 'TOURNAMENT_LADDER') {
      sounds.setAmbienceContext('foodcourt', null);
    } else {
      sounds.setAmbienceContext('mall', null);
    }
  }, [gameState, playerSkinId]);
  // 3-2-1 before the bout starts. Pushing is blocked until it hits zero.
  useEffect(() => {
    if (startCountdown <= 0) return;
    const timer = window.setTimeout(() => setStartCountdown((n) => Math.max(0, n - 1)), 650);
    return () => window.clearTimeout(timer);
  }, [startCountdown]);
  const prevCountdownRef = useRef(0);
  // Nurse Brenda snaps a glove on as the countdown ends
  useEffect(() => {
    const previous = prevCountdownRef.current;
    prevCountdownRef.current = startCountdown;
    if (gameState !== 'PLAYING') return;
    if (startCountdown > 0 && startCountdown !== previous) sounds.playCountdownTick();
    if (previous === 1 && startCountdown === 0) {
      // Brenda keeps her glove snap; everyone else gets the starter's whistle
      if (playerSkinId === 'midwife') sounds.playGloveSnap();
      else sounds.playStartWhistle();
    }
  }, [startCountdown, gameState, playerSkinId]);
  // Initialize 1v1 challenger opponent for the chosen ladder node
  const setupLadderOpponent = useCallback((node: LadderNode) => {
    const base = ALL_COMPETITORS[node.competitorId];
    setCompetitors([
      {
        ...base,
        currentLength: 0,
        currentWeight: 0,
        tension: 0,
        status: 'ready',
        score: 0
      }
    ]);
  }, []);
  // Start a new match (World Map for Tournament Derby, direct Target Range for Precision Trial)
  const handleStartMatch = useCallback(
    (mode: GameMode = 'TOURNAMENT', resetClimb = false) => {
      clearMatchTimers();
      sounds.playPlonkTransition(0.68);
      setPendingJudgeBout(null);
      activeBoutRef.current = null;
      setMealReturnTo('conveyor');
      setGameMode(mode);
      if (mode === 'PRECISION_SNIP') {
        setPrecisionTargetCm(generatePrecisionTarget());
        setLengthCm(0);
        setWeightGrams(0);
        setTension(0);
        setIsPushing(false);
        setIsFarting(false);
        setIsSnipping(false);
        setIsSnapped(false);
        setCleanCut(false);
        setExpression('curious');
        setLastSnipRecord(null);
        lastSnipRecordRef.current = null;
        setLastBoutBanner(null);
        setSmackCount(0);
        setSmackBonusTotal(0);
        setLastSmackTimestamp(0);
        setLastSmackBonus(0);
        setLastShartTimestamp(0);
        isFartingRef.current = false;
        setDroppedEarly(false);
        setQualityScore(35);
        prevQualityTierRef.current = 'coarse';
        setEmotionsHistory(['curious']);
        fartVentAccumRef.current = 0;
        setCompetitors([]);
        setIsFlushing(false);
        setAwaitingFlush(false);
        setInspectZoom(1.35);
        setShowRuler(true);
        setGameState('PLAYING');
      } else {
        if (resetClimb) {
          setDefeatedLadderNodeIds([]);
          setSelectedLadderNodeId(TOURNAMENT_LADDER_NODES[0].id);
        }
        setGameState('TOURNAMENT_LADDER');
      }
    },
    [clearMatchTimers]
  );
  // Confirm RPG meal fighter and begin (or restart) the active play round
  const handleConfirmDiet = useCallback(
    (overrideNode?: LadderNode | unknown) => {
      clearMatchTimers();
      sounds.playClick();
      if (ngxActive) {
        restoreNgxPicks();
      } else {
        resetNgxPicks(false);
      }
      const requested =
        overrideNode && typeof overrideNode == 'object' && 'competitorId' in overrideNode
          ? (overrideNode as LadderNode)
          : activeLadderNode;
      const targetNode = requested.ngxOnly && !ngxActive ? activeLadderNode : requested;
      activeBoutRef.current = {
        ngxActive: ngxActive,
        node: targetNode
      };
      if (targetNode.id !== selectedLadderNodeId) {
        setSelectedLadderNodeId(targetNode.id);
      }
      setLengthCm(0);
      setWeightGrams(0);
      setTension(0);
      setIsPushing(false);
      setIsFarting(false);
      setIsSnipping(false);
      setIsSnapped(false);
      setCleanCut(false);
      setExpression('curious');
      setLastSnipRecord(null);
      lastSnipRecordRef.current = null;
      setLastBoutBanner(null);
      setPendingJudgeBout(null);
      setSmackCount(0);
      setSmackBonusTotal(0);
      setLastSmackTimestamp(0);
      setLastSmackBonus(0);
      setLastShartTimestamp(0);
      isFartingRef.current = false;
      setDroppedEarly(false);
      setQualityScore(35);
      prevQualityTierRef.current = 'coarse';
      setEmotionsHistory(['curious']);
      fartVentAccumRef.current = 0;
      if (gameMode === 'TOURNAMENT') {
        setupLadderOpponent(targetNode);
      } else {
        setCompetitors([]);
      }
      setIsFlushing(false);
      setAwaitingFlush(false);
      setInspectZoom(1.35);
      setShowRuler(true);
      try {
        localStorage.setItem('msa_has_played', '1');
        localStorage.removeItem('msa_new_climb');
      } catch {
        // ignore
      }
      setHasPlayed(true);
      setNewClimbFlag(false);
      setStartCountdown(3);
      setGameState('PLAYING');
    },
    [
      activeLadderNode,
      selectedLadderNodeId,
      gameMode,
      setupLadderOpponent,
      playerSkinId,
      ngxActive,
      resetNgxPicks,
      restoreNgxPicks,
      clearMatchTimers
    ]
  );
  const handleCycleInspectZoom = useCallback(() => {
    sounds.playClick();
    setInspectZoom((z) => (z < 1.2 ? 1.4 : z < 1.65 ? 1.85 : 1));
  }, []);
  const handleToggleRuler = useCallback(() => {
    sounds.playClick();
    setShowRuler((r) => !r);
  }, []);
  // Interactive Whirlpool Flush Action
  const handleTriggerFlush = useCallback(() => {
    if (!isFlushing) {
      triggerHaptic([60, 40, 100, 60, 180, 80, 240]);
      sounds.playFlush(true);
      setIsFlushing(true);
      setAwaitingFlush(false);
    }
  }, [isFlushing]);
  const handleFlushComplete = useCallback(() => {
    setIsFlushing(false);
    setAwaitingFlush(false);
    if (gameModeRef.current === 'TOURNAMENT') {
      const rec = lastSnipRecordRef.current;
      const opponent = competitorsRef.current[0];
      const bout = activeBoutRef.current;
      const node = bout?.node ?? activeLadderNodeRef.current;
      const finalRecord = rec ?? {
        gameMode: 'TOURNAMENT',
        lengthCm: 0,
        weightGrams: 0,
        cleanCut: false,
        waterHit: false,
        snapped: true,
        peakTension: 100,
        expression: 'snapped',
        cleanBonus: 0,
        weightBonus: 0,
        totalPoints: 0,
        timestamp: Date.now(),
        qualityScore: 15
      };
      const evaluation = evaluateChampionBoutWithJudges(
        finalRecord,
        opponent,
        node.waterDepthCm,
        (bout ? bout.ngxActive : isNgxActive()) ? rollGuestJudgeCount() : 0,
        !!node.goldenToilet,
        node.tier
      );
      setPendingJudgeBout({
        evaluation,
        node,
        record: finalRecord,
        opponent
      });
    } else setGameState('ROUND_SUMMARY');
  }, []);
  // The medal ceremony plays once before the championship card. It can be watched again from there.
  const [ceremony, setCeremony] = useState<CeremonyDetails | null>(null);
  const [ceremonyPlaying, setCeremonyPlaying] = useState(false);
  const handleCeremonyDone = useCallback(() => setCeremonyPlaying(false), []);
  // Bank the bout result once, then go where the chosen scorecard button leads
  const settledBoutRef = useRef('');
  const settleBout = useCallback(
    (exit: BoutExit) => {
      if (!pendingJudgeBout) return;
      const { evaluation, node, record: record } = pendingJudgeBout;
      const boutKey = `${record?.timestamp ?? 0}:${node.id}:${evaluation.totalScore}`;
      if (settledBoutRef.current === boutKey) return;
      settledBoutRef.current = boutKey;
      clearMatchTimers();
      nextSlideRef.current = 'forward';
      setPendingJudgeBout(null);
      const outcome = resolveBoutExit({
        won: evaluation.won,
        isBoss: !!node.isBoss,
        nodeId: node.id,
        nextIds: node.nextIds,
        defeatedNodeIds: defeatedLadderNodeIds,
        firstNodeId: TOURNAMENT_LADDER_NODES[0].id,
        exit
      });
      setDefeatedLadderNodeIds(outcome.defeatedNodeIds);
      if (outcome.selectedNodeId) {
        setSelectedLadderNodeId(outcome.selectedNodeId);
      }
      if (evaluation.won) {
        setScoutedNodeId(null);
      }
      if (outcome.tournamentWin) {
        const bronzeNode = defeatedLadderNodeIds
          .map((id) => TOURNAMENT_LADDER_NODES.find((n) => n.id === id))
          .filter((n) => n && n.competitorId !== node.competitorId)
          .pop();
        setCeremony({
          fighterId: activePlayerSkin.id,
          fighterName: activePlayerSkin.name,
          lengthCm: evaluation.playerLengthCm,
          weightGrams: evaluation.playerWeightGrams,
          meal: selectedDiet,
          silver: {
            id: node.competitorId,
            name: evaluation.opponentName,
            lengthCm: evaluation.opponentLengthCm
          },
          bronze: bronzeNode
            ? {
                id: bronzeNode.competitorId,
                name: ALL_COMPETITORS[bronzeNode.competitorId].name,
                venue: bronzeNode.toiletStopName
              }
            : null
        });
        setCeremonyPlaying(true);
        setTournamentsWon((prev) => {
          const next = prev + 1;
          try {
            localStorage.setItem('msa_trophies', String(next));
          } catch {
            // ignore
          }
          return next;
        });
        setLastBoutBanner(null);
        try {
          localStorage.removeItem('msa_has_played');
          localStorage.setItem('msa_new_climb', '1');
        } catch {
          // ignore
        }
        setHasPlayed(false);
        setNewClimbFlag(true);
      } else
        setLastBoutBanner({
          won: evaluation.won,
          lengthCm: evaluation.playerLengthCm,
          weightGrams: evaluation.playerWeightGrams,
          points: record?.totalPoints || 0,
          goldenAscended: record?.goldenAscended,
          opponentName: evaluation.opponentName,
          opponentLengthCm: evaluation.opponentLengthCm,
          judgeScore: evaluation.totalScore,
          judgeMax: evaluation.maxTotal
        });
      if (outcome.destination === 'REMATCH') {
        handleConfirmDiet(outcome.tournamentWin ? TOURNAMENT_LADDER_NODES[0] : node);
      } else {
        if (outcome.dietReturnTo) {
          setMealReturnTo(outcome.dietReturnTo);
        }
        setGameState(outcome.destination);
      }
    },
    [pendingJudgeBout, defeatedLadderNodeIds, handleConfirmDiet, clearMatchTimers, activePlayerSkin, selectedDiet]
  );
  // A win is the player's the moment the judges rule. Store it now, so closing the tab on the
  // scorecard can't cost them the stop. settleBout writes the same values when they leave.
  useEffect(() => {
    if (!pendingJudgeBout?.evaluation.won) return;
    const { node } = pendingJudgeBout;
    const outcome = resolveBoutExit({
      won: true,
      isBoss: !!node.isBoss,
      nodeId: node.id,
      nextIds: node.nextIds,
      defeatedNodeIds: defeatedLadderNodeIds,
      firstNodeId: TOURNAMENT_LADDER_NODES[0].id,
      exit: 'next'
    });
    try {
      localStorage.setItem('msa_ladder_defeated', JSON.stringify(outcome.defeatedNodeIds));
      if (outcome.selectedNodeId) {
        localStorage.setItem('msa_ladder_selected', outcome.selectedNodeId);
      }
      if (outcome.tournamentWin) {
        localStorage.setItem('msa_trophies', String(tournamentsWon + 1));
        localStorage.removeItem('msa_has_played');
        localStorage.setItem('msa_new_climb', '1');
      }
    } catch {
      // ignore
    }
  }, [pendingJudgeBout, defeatedLadderNodeIds, tournamentsWon]);
  // Send each tournament result to the player's Portrait, once. Wins that fail to send are kept and retried.
  const portraitSyncedRef = useRef('');
  const [portraitSync, setPortraitSync] = useState<PortraitSaveStatus | null>(null);
  useEffect(() => {
    if (!pendingJudgeBout || NGX_PREVIEW_BUILD) return;
    const { evaluation, node, record: record } = pendingJudgeBout;
    const boutKey = `${record?.timestamp ?? 0}:${evaluation.totalScore}:${evaluation.opponentName}`;
    if (portraitSyncedRef.current === boutKey) return;
    portraitSyncedRef.current = boutKey;
    const judgeScore30 =
      evaluation.maxTotal > 0
        ? Math.round((evaluation.totalScore / evaluation.maxTotal) * 30)
        : evaluation.totalScore;
    const basePoints = evaluation.goldenBowl
      ? Math.round((record?.totalPoints ?? 0) / 1.1)
      : (record?.totalPoints ?? 0);
    const savedWins = loadSavedCount('msa_portrait_wins');
    const pendingWins = loadSavedCount('msa_portrait_wins_pending');
    const totalWins = savedWins + pendingWins + +!!evaluation.won;
    // Count the win as waiting before sending it, so closing the tab mid-save can't lose it.
    if (evaluation.won) {
      try {
        localStorage.setItem('msa_portrait_wins_pending', String(pendingWins + 1));
      } catch {
        // ignore
      }
    }
    setPortraitSync('saving');
    savePortraitRecords(
      {
        msaBestScore: judgeScore30,
        msaLongestCm: evaluation.playerLengthCm,
        msaWins: totalWins
      },
      {
        totalScore: judgeScore30,
        maxTotal: 30,
        points: basePoints,
        lengthCm: evaluation.playerLengthCm,
        weightGrams: evaluation.playerWeightGrams,
        qualityScore: evaluation.playerQualityScore,
        character: activePlayerSkin.name,
        characterId: playerSkinId,
        location: node.toiletStopName || node.arenaName,
        opponent: evaluation.opponentName,
        mode: 'Tournament',
        date: new Date(record?.timestamp ?? Date.now()).toISOString().slice(0, 10),
        won: evaluation.won,
        golden: !!(evaluation.goldenBowl || node.goldenToilet),
        alienJudges: evaluation.judges.some((judge) => judge.isGuest || judge.glyphScore),
        meal: {
          main: selectedDiet.main.name,
          drink: selectedDiet.drink.name,
          side: selectedDiet.side.name,
          diet: selectedDiet.name
        },
        judges: evaluation.judges.map((judge) => ({
          name: judge.name,
          title: judge.title,
          criterion: judge.criterion,
          score: judge.score,
          glyphScore: judge.glyphScore,
          isGuest: judge.isGuest,
          alien: judge.alienVariant !== undefined
        }))
      }
    ).then((status) => {
      setPortraitSync(status);
      try {
        if (status === 'saved') {
          localStorage.setItem('msa_portrait_wins', String(totalWins));
          localStorage.removeItem('msa_portrait_wins_pending');
        }
      } catch {
        // ignore
      }
    });
  }, [pendingJudgeBout, activePlayerSkin, playerSkinId, selectedDiet]);
  // The Push / Strain action
  const handlePushStart = useCallback(() => {
    if (!(gameState !== 'PLAYING' || isSnapped || isSnipping || startCountdown > 0)) {
      setIsPushing(true);
      lastStrainPulseAtRef.current = Date.now();
      sounds.playStrain(0.6, 1, playerSkinId);
    }
  }, [gameState, isSnapped, isSnipping, playerSkinId, startCountdown]);
  const handlePushEnd = useCallback(() => {
    setIsPushing(false);
  }, []);
  useEffect(() => {
    isFartingRef.current = isFarting;
  }, [isFarting]);
  // Fart Boost action (with random Shart chance on release)
  const handleFartStart = useCallback(() => {
    if (!(gameState !== 'PLAYING' || isSnapped || isSnipping || lengthCm < 0.5)) {
      isFartingRef.current = true;
      setIsFarting(true);
    }
  }, [gameState, isSnapped, isSnipping, lengthCm]);
  const handleFartEnd = useCallback(() => {
    if (
      isFartingRef.current &&
      ((isFartingRef.current = false),
      setIsFarting(false),
      gameState === 'PLAYING' && !isSnapped && !isSnipping && lengthCm >= 0.5)
    ) {
      const now = Date.now();
      if (now - lastShartAtRef.current >= 1400) {
        // Rare shart (~6.5%–11.5% per fart release -> roughly once every ~2 levels)
        const shartChance = Math.min(
          0.125,
          Math.max(0.04, (0.065 + (tension / 100) * 0.05) * effectiveStats.shartChanceMult)
        );
        if (Math.random() < shartChance) {
          lastShartAtRef.current = now;
          setLastShartTimestamp(now);
          sounds.playShart();
          triggerHaptic([45, 25, 70]);
        }
      }
    }
  }, [gameState, isSnapped, isSnipping, lengthCm, tension, effectiveStats.shartChanceMult]);
  const smackDropRiskPct = Math.max(
    6,
    Math.min(88, Math.round(10 + tension * 0.3 + smackCount * 10 + effectiveStats.slapRiskMod))
  );
  const smackRewardPreview = Math.round(
    (190 + lengthCm * 16 + smackCount * 160) * effectiveStats.slapBonusMult
  );
  // RISK-REWARD: SMACK BUM (Massive bonus points + quality boost, or risk dropping turd—which also works as a Daredevil Slap-Drop in Precision Sniper!)
  const handleSmackBum = useCallback(
    (side?: 'left' | 'right') => {
      if (gameState !== 'PLAYING' || lengthCm < 3 || isSnapped || isSnipping) return;
      const chosenSide = side || (Math.random() < 0.5 ? 'left' : 'right');
      const riskPct = Math.max(
        6,
        Math.min(88, Math.round(10 + tension * 0.3 + smackCount * 10 + effectiveStats.slapRiskMod))
      );
      const rewardPts = Math.round((190 + lengthCm * 16 + smackCount * 160) * effectiveStats.slapBonusMult);
      const triggersDrop = Math.random() * 100 < riskPct;
      const slapAudioOpts = {
        tone: activeAssProfile.audio.slapTone,
        volumeScale: activeAssProfile.audio.slapVolume,
        pitchMult: activeAssProfile.audio.slapPitchMult
      };
      setLastSmackSide(chosenSide);
      setLastSmackTimestamp(Date.now());
      if (triggersDrop) {
        const isPrecision = gameMode === 'PRECISION_SNIP';
        const errCm = Math.abs(lengthCm - precisionTargetCm);
        const passedPrecision = isPrecision && errCm <= 3.5;
        sounds.playButtSmack(passedPrecision, slapAudioOpts);
        triggerHaptic([120, 40, 200]);
        setIsPushing(false);
        setIsFarting(false);
        setDroppedEarly(true);
        setIsSnipping(true);
        setExpression(passedPrecision ? 'triumphant' : 'panicked');
        setLastSmackBonus(passedPrecision ? rewardPts : 0);
        const nextSmackCount = smackCount + 1;
        setSmackCount(nextSmackCount);
        setMatchTimeout(() => {
          const currentTierMeta = QUALITY_TIERS[qualityTier];
          const qualityMultiplier = passedPrecision ? currentTierMeta.multiplier : 1;
          const totalPoints = isPrecision
            ? Math.round(
                (getPrecisionAccuracyBonus(errCm) +
                  lengthCm * 10 +
                  (passedPrecision ? Math.round(150 * effectiveStats.slapBonusMult) + smackBonusTotal : 0)) *
                  qualityMultiplier *
                  effectiveStats.scoreMult
              )
            : Math.max(
                10,
                Math.round(
                  (lengthCm * 14 + weightGrams * 0.5) * 0.8 * effectiveStats.scoreMult * goldenBowlMult
                )
              );
          const goldenAscended = totalPoints >= goldenScoreThreshold;
          const newlyUnlocked: string[] = [];
          if (passedPrecision) {
            newlyUnlocked.push('cheeky_gambler');
          }
          if (goldenAscended) {
            newlyUnlocked.push('golden_idol');
          }
          if (newlyUnlocked.length > 0) {
            saveAchievements(newlyUnlocked);
          }
          const record: SnipRecord = {
            gameMode,
            lengthCm,
            weightGrams,
            cleanCut: false,
            waterHit: false,
            snapped: false,
            droppedEarly: true,
            peakTension: tension,
            expression: passedPrecision ? 'triumphant' : 'panicked',
            cleanBonus: 0,
            weightBonus: Math.round(weightGrams * 0.5),
            totalPoints,
            goldenAscended,
            timestamp: Date.now(),
            qualityScore,
            qualityTier,
            qualityMultiplier,
            qualityBonus: passedPrecision ? Math.round(totalPoints * 0.15) : 0,
            emotionsExperiencedCount: emotionsHistory.length,
            unlockedAchievementIds: newlyUnlocked,
            smackCount: nextSmackCount,
            smackBonus: passedPrecision
              ? smackBonusTotal + Math.round(150 * effectiveStats.slapBonusMult)
              : 0,
            dietId: selectedDiet.id,
            dietName: selectedDiet.name,
            mealMainId: selectedDiet.main.id,
            mealDrinkId: selectedDiet.drink.id,
            mealSideId: selectedDiet.side.id,
            precisionTargetCm: isPrecision ? precisionTargetCm : undefined,
            precisionErrorCm: isPrecision ? Number(errCm.toFixed(2)) : undefined,
            precisionPassed: isPrecision ? passedPrecision : undefined
          };
          setLastSnipRecord(record);
          lastSnipRecordRef.current = record;
          saveRecord(record);
          setMatchTimeout(() => {
            setAwaitingFlush(true);
          }, 750);
        }, 320);
      } else {
        sounds.playButtSmack(true, slapAudioOpts);
        triggerHaptic([50, 30, 90]);
        setSmackCount((c) => c + 1);
        setSmackBonusTotal((b) => b + rewardPts);
        setLastSmackBonus(rewardPts);
        setQualityScore((q) => Math.min(100, Number((q + 7 * effectiveStats.qualityGainMult).toFixed(2))));
        setTension((t) => Math.min(98, t + 6));
      }
    },
    [
      gameState,
      gameMode,
      precisionTargetCm,
      lengthCm,
      isSnapped,
      isSnipping,
      tension,
      smackCount,
      smackBonusTotal,
      weightGrams,
      qualityScore,
      qualityTier,
      emotionsHistory,
      selectedDiet,
      activeAssProfile,
      effectiveStats,
      goldenScoreThreshold,
      saveAchievements,
      setMatchTimeout
    ]
  );
  // The Decisive Regular Snip Action
  const handleSnip = useCallback(() => {
    if (!(gameState !== 'PLAYING' || lengthCm < 2 || isSnapped || isSnipping)) {
      setIsPushing(false);
      setIsSnipping(true);
      sounds.playSnip();
      triggerHaptic([30]);
      setMatchTimeout(() => {
        setCleanCut(true);
        setExpression('triumphant');
        const isPrecision = gameMode === 'PRECISION_SNIP';
        const errCm = Math.abs(lengthCm - precisionTargetCm);
        const passedPrecision = isPrecision && errCm <= 3.5;
        const lengthBonus = isPrecision ? lengthCm * 10 : lengthCm * 20;
        const weightBonus = isPrecision ? weightGrams * 0.35 : weightGrams * 1.1;
        const precisionBonus = isPrecision ? getPrecisionAccuracyBonus(errCm) : 0;
        const rawBase = lengthBonus + weightBonus + 150 + precisionBonus + smackBonusTotal;
        const qualityMultiplier = QUALITY_TIERS[qualityTier].multiplier;
        const qualityBonus = Math.round(rawBase * (qualityMultiplier - 1));
        const totalPoints = Math.round(
          rawBase * qualityMultiplier * effectiveStats.scoreMult * goldenBowlMult
        );
        const goldenAscended = totalPoints >= goldenScoreThreshold;
        const newlyUnlocked: string[] = [];
        if (qualityScore >= 55) {
          newlyUnlocked.push('artisanal_touch');
        }
        if (qualityScore >= 75) {
          newlyUnlocked.push('sentient_soul');
        }
        if (qualityTier === 'sentient' || qualityTier === 'transcendent') {
          newlyUnlocked.push('grand_cru_pinch');
        }
        if (goldenAscended) {
          newlyUnlocked.push('golden_idol');
        }
        if (fartVentAccumRef.current >= 2) {
          newlyUnlocked.push('fart_alchemist');
        }
        if (emotionsHistory.length >= 4) {
          newlyUnlocked.push('drama_queen');
        }
        if (smackCount >= 1 && lengthCm >= 20) {
          newlyUnlocked.push('cheeky_gambler');
        }
        if (newlyUnlocked.length > 0) {
          saveAchievements(newlyUnlocked);
        }
        const record: SnipRecord = {
          gameMode,
          lengthCm,
          weightGrams,
          cleanCut: true,
          waterHit: false,
          snapped: false,
          droppedEarly: false,
          peakTension: tension,
          expression: 'triumphant',
          cleanBonus: 150,
          weightBonus: Math.round(weightBonus),
          totalPoints,
          goldenAscended,
          timestamp: Date.now(),
          qualityScore,
          qualityTier,
          qualityMultiplier,
          qualityBonus,
          emotionsExperiencedCount: emotionsHistory.length,
          unlockedAchievementIds: newlyUnlocked,
          smackCount,
          smackBonus: smackBonusTotal,
          dietId: selectedDiet.id,
          dietName: selectedDiet.name,
          mealMainId: selectedDiet.main.id,
          mealDrinkId: selectedDiet.drink.id,
          mealSideId: selectedDiet.side.id,
          precisionTargetCm: isPrecision ? precisionTargetCm : undefined,
          precisionErrorCm: isPrecision ? Number(errCm.toFixed(2)) : undefined,
          precisionPassed: isPrecision ? passedPrecision : undefined
        };
        setLastSnipRecord(record);
        lastSnipRecordRef.current = record;
        saveRecord(record);
        setMatchTimeout(() => {
          setAwaitingFlush(true);
        }, 750);
      }, 350);
    }
  }, [
    gameState,
    gameMode,
    precisionTargetCm,
    lengthCm,
    isSnapped,
    isSnipping,
    weightGrams,
    tension,
    qualityScore,
    qualityTier,
    emotionsHistory,
    saveAchievements,
    selectedDiet,
    effectiveStats,
    smackCount,
    smackBonusTotal,
    goldenScoreThreshold,
    setMatchTimeout
  ]);
  // Handle premature snap
  const triggerPrematureSnap = useCallback(() => {
    setIsPushing(false);
    setIsSnapped(true);
    setExpression('snapped');
    sounds.playSnapBreak();
    triggerHaptic([120, 60, 200]);
    setMatchTimeout(() => {
      sounds.playPlop(0.5, playerSkinId);
      const snappedLen = Number((lengthCm * 0.35).toFixed(1));
      const penaltyScore = Math.max(0, Math.round(lengthCm * 4 * goldenBowlMult));
      const penalizedQualityScore = Math.max(10, Math.round(qualityScore * 0.35));
      const isPrecision = gameMode === 'PRECISION_SNIP';
      const record: SnipRecord = {
        gameMode,
        lengthCm: snappedLen,
        weightGrams: Number((weightGrams * 0.35).toFixed(1)),
        cleanCut: false,
        waterHit: false,
        snapped: true,
        droppedEarly: false,
        peakTension: 100,
        expression: 'snapped',
        cleanBonus: 0,
        weightBonus: 0,
        totalPoints: penaltyScore,
        goldenAscended: false,
        timestamp: Date.now(),
        qualityScore: penalizedQualityScore,
        qualityTier: 'coarse',
        qualityMultiplier: 1,
        qualityBonus: 0,
        emotionsExperiencedCount: emotionsHistory.length,
        unlockedAchievementIds: [],
        smackCount,
        smackBonus: 0,
        dietId: selectedDiet.id,
        dietName: selectedDiet.name,
        mealMainId: selectedDiet.main.id,
        mealDrinkId: selectedDiet.drink.id,
        mealSideId: selectedDiet.side.id,
        precisionTargetCm: isPrecision ? precisionTargetCm : undefined,
        precisionErrorCm: isPrecision
          ? Number(Math.abs(snappedLen - precisionTargetCm).toFixed(2))
          : undefined,
        precisionPassed: !isPrecision && undefined
      };
      setLastSnipRecord(record);
      lastSnipRecordRef.current = record;
      saveRecord(record);
      setMatchTimeout(() => {
        setAwaitingFlush(true);
      }, 800);
    }, 400);
  }, [
    gameMode,
    precisionTargetCm,
    lengthCm,
    weightGrams,
    qualityScore,
    emotionsHistory,
    selectedDiet,
    smackCount,
    playerSkinId,
    setMatchTimeout,
    goldenBowlMult
  ]);
  // Save record to local storage
  const saveRecord = (rec: SnipRecord) => {
    setBestRecords((prev) => {
      // Newest 20 runs, plus any older run that still holds the best score, length or weight,
      // so personal bests never quietly drop off. Same array, same key.
      const all = [rec, ...prev];
      const updated = all.slice(0, 20);
      for (const pick of [
        (r: SnipRecord) => r.totalPoints,
        (r: SnipRecord) => r.lengthCm,
        (r: SnipRecord) => r.weightGrams
      ]) {
        const best = all.reduce((a, b) => (pick(b) > pick(a) ? b : a), all[0]);
        if (!updated.includes(best)) updated.push(best);
      }
      try {
        localStorage.setItem('msa_records', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };
  // Keyboard shortcut listeners (Scoped cleanly to active gameplay + global Mute/Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey || e.altKey || e.repeat)) {
        if (e.code === 'KeyM') handleToggleSound();
        else if (e.code === 'Escape') {
          if (showInspectModal) {
            setShowInspectModal(false);
          } else if (showHallOfFame) {
            setShowHallOfFame(false);
          } else if (showHelp) {
            setShowHelp(false);
          }
        } else if (!(
          gameState !== 'PLAYING' ||
          showHelp ||
          showHallOfFame ||
          showInspectModal ||
          pendingJudgeBout
        )) {
          if (e.code === 'Space' || e.code === 'Enter') {
            const target = e.target as HTMLElement | null;
            const tag = target?.tagName;
            if (
              tag === 'BUTTON' ||
              tag === 'INPUT' ||
              tag === 'SELECT' ||
              tag === 'TEXTAREA' ||
              target?.isContentEditable
            )
              return;
          }
          if (awaitingFlush && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF')) {
            e.preventDefault();
            handleTriggerFlush();
          } else if (e.code === 'Space') {
            e.preventDefault();
            spaceHeldRef.current = true;
            if (!isPushing) {
              handlePushStart();
            }
          } else if (e.code === 'KeyF') {
            e.preventDefault();
            fartKeyHeldRef.current = true;
            if (!isFarting) {
              handleFartStart();
            }
          } else if (e.code === 'KeyS') {
            e.preventDefault();
            handleSmackBum();
          } else if (e.code === 'Enter') {
            e.preventDefault();
            handleSnip();
          } else if (e.code === 'KeyR') {
            e.preventDefault();
            handleConfirmDiet();
          }
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && spaceHeldRef.current) {
        spaceHeldRef.current = false;
        e.preventDefault();
        handlePushEnd();
      } else if (e.code === 'KeyF' && fartKeyHeldRef.current) {
        fartKeyHeldRef.current = false;
        e.preventDefault();
        handleFartEnd();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    gameState,
    showHelp,
    showHallOfFame,
    showInspectModal,
    pendingJudgeBout,
    handlePushStart,
    handlePushEnd,
    handleFartStart,
    handleFartEnd,
    handleSmackBum,
    handleSnip,
    handleTriggerFlush,
    handleConfirmDiet,
    handleToggleSound,
    awaitingFlush,
    isPushing,
    isFarting
  ]);
  // Holding a button on a touch screen must never open the browser's menu. Links keep theirs.
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const touch = (e as PointerEvent).pointerType === 'touch' || window.matchMedia('(pointer: coarse)').matches;
      if (touch && !(e.target as Element | null)?.closest?.('a[href], input, textarea')) e.preventDefault();
    };
    document.addEventListener('contextmenu', onContextMenu);
    return () => document.removeEventListener('contextmenu', onContextMenu);
  }, []);
  // Safety release for tap-and-hold controls if window loses focus or tab hides
  useEffect(() => {
    const releaseActiveHolds = () => {
      spaceHeldRef.current = false;
      fartKeyHeldRef.current = false;
      setIsPushing(false);
      isFartingRef.current = false;
      setIsFarting(false);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        releaseActiveHolds();
      }
    };
    window.addEventListener('blur', releaseActiveHolds);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', releaseActiveHolds);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
  // Active Game Loop Physics & Competitor AI Simulation
  useEffect(() => {
    if (gameState !== 'PLAYING' || isSnipping || isSnapped) return;
    const interval = setInterval(() => {
      if (isFarting) {
        setLengthCm((prev) => {
          const next = prev + FART_GROWTH_CM_PER_SEC * effectiveStats.pushSpeedMult * 0.05;
          setWeightGrams(next * 12.5 * effectiveStats.bonusWeightMult);
          return next >= waterDepth ? (triggerPrematureSnap(), waterDepth) : next;
        });
        // Fart vents gas and relieves sphincter tension scaled by Drink/Meal + Character fartVentMult
        const fartRelief = 2.2 * effectiveStats.fartVentMult;
        setTension((prev) => Math.max(0, prev - fartRelief));
      } else if (isPushing) {
        setLengthCm((prev) => {
          const next = prev + PUSH_GROWTH_CM_PER_SEC * effectiveStats.pushSpeedMult * 0.05;
          setWeightGrams(next * 12.5 * effectiveStats.bonusWeightMult);
          return next >= waterDepth ? (triggerPrematureSnap(), waterDepth) : next;
        });
        // Tension increases while pushing, accelerating as log gets longer
        setTension((prev) => {
          const next =
            prev +
            1.35 *
              effectiveStats.tensionRiseMult *
              (1 + (lengthCm / 20) * (1 / effectiveStats.tensileStrengthMult));
          return next >= 100
            ? (triggerPrematureSnap(), 100)
            : (next > 80 && Math.random() < 0.2 && sounds.playTensionWarning(), next);
        });
        // Sustained strain rumble pulse scaled to tension for continuous Web Audio response
        const nowMs = Date.now();
        if (nowMs - lastStrainPulseAtRef.current >= 210) {
          lastStrainPulseAtRef.current = nowMs;
          sounds.playStrain(Math.min(1, 0.25 + (tension / 100) * 0.75), 0.58, playerSkinId);
        }
        // Squeak periodically
        if (Math.random() < 0.15) {
          sounds.playSqueak(1 + Math.random() * 0.4, playerSkinId);
        }
      } else setTension((prev) => Math.max(0, prev - 1.8 * effectiveStats.cooldownMult));
      // Update Poop Quality Meter based on strain pacing & meal + character qualityGainMult
      setQualityScore((prevQ) => {
        let delta = 0;
        if (isFarting) {
          delta += 0.26;
          fartVentAccumRef.current += 0.05;
        } else if (isPushing) {
          if (tension >= 20 && tension <= 75) {
            delta += 0.21;
          } else if (tension > 75 && tension <= 94) {
            delta += 0.29;
          } else if (tension > 95) {
            delta -= 0.65;
          }
        } else {
          delta += 0.04;
        }
        const scaledDelta = prevQ > 75 ? Math.max(0.2, (100 - prevQ) / 25) : 1;
        const scaledDelta_2 = delta > 0 ? delta * effectiveStats.qualityGainMult * scaledDelta : delta;
        return Math.min(100, Math.max(15, Number((prevQ + scaledDelta_2).toFixed(2))));
      });
      // Update emotive expression and record unique emotional experience
      let nextExpr: PoopExpression = 'curious';
      nextExpr =
        tension > 85
          ? 'panicked'
          : tension > 55 || isPushing
            ? 'sweating'
            : lengthCm > 25
              ? 'determined'
              : lengthCm > 10
                ? 'happy'
                : 'curious';
      setExpression(nextExpr);
      setEmotionsHistory((prevEmotions) =>
        prevEmotions.includes(nextExpr)
          ? prevEmotions
          : (setQualityScore((q) => Math.min(100, q + 3.5)), [...prevEmotions, nextExpr])
      );
      if (gameMode === 'TOURNAMENT') {
        setCompetitors((prevCompetitors) =>
          prevCompetitors.map((comp) => {
            if (comp.status === 'snipped' || comp.status === 'snapped') return comp;
            const oppProfile = composeMealProfile(comp.mealSelection);
            const isBotPushing = Math.random() < 0.85;
            let newLength = comp.currentLength;
            let newTension = comp.tension;
            let newStatus: Competitor['status'] = comp.status;
            if (isBotPushing) {
              newStatus = 'pushing';
              newLength += comp.pushSpeed * 0.05 * (0.8 + Math.random() * 0.4);
              newTension += 1.4 * oppProfile.tensionRiseMult * (1 + newLength / 35);
            } else {
              newTension = Math.max(0, newTension - 2);
            }
            const newWeight = newLength * 12 * oppProfile.bonusWeightMult;
            if (newLength >= comp.tensileLimit || newTension >= 100)
              return {
                ...comp,
                status: 'snapped',
                currentLength: Number((newLength * 0.35).toFixed(1)),
                currentWeight: Number((newWeight * 0.35).toFixed(1)),
                dialogue: 'Darn it! Lost my continuous piece!',
                score: Math.round(newLength * 5)
              };
            if (newLength >= comp.targetLength || (newTension > 85 && Math.random() < 0.4)) {
              const score = Math.round(newLength * 20 + newWeight * 0.9 + 120);
              return {
                ...comp,
                status: 'snipped',
                currentLength: Number(newLength.toFixed(1)),
                currentWeight: Number(newWeight.toFixed(1)),
                dialogue: `Snipped clean at ${newLength.toFixed(1)} cm!`,
                score
              };
            }
            return {
              ...comp,
              status: newStatus,
              currentLength: newLength,
              currentWeight: newWeight,
              tension: newTension
            };
          })
        );
      }
    }, 50);
    return () => clearInterval(interval);
  }, [
    gameState,
    gameMode,
    isPushing,
    isFarting,
    isSnipping,
    isSnapped,
    lengthCm,
    effectiveStats,
    waterDepth,
    tension,
    triggerPrematureSnap,
    playerSkinId
  ]);
  const navStateRef = useRef({
    gameState,
    showHelp: showHelp,
    showHallOfFame: showHallOfFame,
    showInspectModal,
    pendingJudgeBout,
    dietReturnTo: mealReturnTo,
    whoBackTarget: whoBackTarget
  });
  navStateRef.current = {
    gameState,
    showHelp: showHelp,
    showHallOfFame: showHallOfFame,
    showInspectModal,
    pendingJudgeBout,
    dietReturnTo: mealReturnTo,
    whoBackTarget: whoBackTarget
  };
  const settleBoutRef = useRef(settleBout);
  settleBoutRef.current = settleBout;
  // Browser Back & Mobile Back Gesture Support
  useEffect(() => {
    try {
      window.history.replaceState(
        {
          gameState: 'LANDING'
        },
        ''
      );
    } catch {
      // ignore
    }
    const handlePopState = (e: PopStateEvent) => {
      const nav = navStateRef.current;
      const stayHere = () => {
        try {
          window.history.pushState(
            {
              gameState: nav.gameState
            },
            ''
          );
        } catch {
          // ignore
        }
      };
      if (nav.showInspectModal) {
        setShowInspectModal(false);
        stayHere();
      } else if (nav.showHallOfFame) {
        setShowHallOfFame(false);
        stayHere();
      } else if (nav.showHelp) {
        setShowHelp(false);
        stayHere();
      } else if (nav.pendingJudgeBout) {
        nextSlideRef.current = 'forward';
        settleBoutRef.current('next');
      } else if (
        nav.dietReturnTo === 'match' &&
        (nav.gameState === 'SELECT_DIET' || nav.gameState === 'CHARACTER_SELECT')
      ) {
        const backToEat = nav.gameState === 'CHARACTER_SELECT' && nav.whoBackTarget === 'SELECT_DIET';
        nextSlideRef.current = backToEat ? 'back' : 'forward';
        setSlideDirection(backToEat ? 'back' : 'forward');
        setGameState(backToEat ? 'SELECT_DIET' : 'PLAYING');
        try {
          window.history.pushState(
            {
              gameState: 'TOURNAMENT_LADDER'
            },
            ''
          );
        } catch {
          // ignore
        }
      } else if (nav.gameState === 'ROUND_SUMMARY' || nav.gameState === 'TOURNAMENT_WIN') {
        const target = nav.gameState === 'ROUND_SUMMARY' ? 'SELECT_DIET' : 'CHARACTER_SELECT';
        nextSlideRef.current = 'back';
        setSlideDirection('back');
        setGameState(target);
        try {
          window.history.pushState(
            {
              gameState: target
            },
            ''
          );
        } catch {
          // ignore
        }
      } else {
        if (nav.gameState === 'PLAYING') {
          clearMatchTimers();
          setIsPushing(false);
          setIsFarting(false);
          activeBoutRef.current = null;
          if (nav.dietReturnTo === 'match') {
            setMealReturnTo('conveyor');
          }
        }
        nextSlideRef.current = 'back';
        setSlideDirection('back');
        setGameState(screenForHistoryEntry(e.state?.gameState));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [clearMatchTimers]);
  // Add a browser history entry for each screen the Back button can return to
  useEffect(() => {
    if (belongsInHistory(gameState, mealReturnTo))
      try {
        if (window.history.state?.gameState !== gameState) {
          window.history.pushState(
            {
              gameState
            },
            ''
          );
        }
      } catch {
        // ignore
      }
  }, [gameState, mealReturnTo]);
  const handleRetryStage = () => {
    sounds.playFlush();
    if (gameMode === 'PRECISION_SNIP') {
      setPrecisionTargetCm(generatePrecisionTarget());
    }
    handleConfirmDiet(activeLadderNode);
  };
  const handleMainMenu = () => {
    clearMatchTimers();
    sounds.playPlonkTransition(0.68);
    setPendingJudgeBout(null);
    activeBoutRef.current = null;
    setMealReturnTo('conveyor');
    setWhoBackTarget(null);
    setIsPushing(false);
    setIsFarting(false);
    setGameState('CHARACTER_SELECT');
  };
  const bestScoreRecord = bestRecords.length > 0 ? Math.max(...bestRecords.map((r) => r.totalPoints)) : 0;
  const bestLengthRecord = bestRecords.length > 0 ? Math.max(...bestRecords.map((r) => r.lengthCm)) : 0;
  const hasGoldAward = bestRecords.some((r) => !!r.goldenAscended);
  const livePrecisionErr = Math.abs(lengthCm - precisionTargetCm);
  const liveProjectedScore = Math.round(
    goldenBowlMult *
      Math.round(
        gameMode === 'PRECISION_SNIP'
          ? (getPrecisionAccuracyBonus(livePrecisionErr) + lengthCm * 10 + 150 + smackBonusTotal) *
              QUALITY_TIERS[qualityTier].multiplier *
              effectiveStats.scoreMult
          : (lengthCm * 20 + weightGrams * 1.1 + 150 + smackBonusTotal) *
              QUALITY_TIERS[qualityTier].multiplier *
              effectiveStats.scoreMult
      )
  );
  const isGoldenAscendedLive =
    !isSnapped &&
    !(droppedEarly && gameMode !== 'PRECISION_SNIP') &&
    liveProjectedScore >= goldenScoreThreshold;
  const beatenRivalIds = useMemo(
    () => TOURNAMENT_LADDER_NODES.filter((n) => defeatedLadderNodeIds.includes(n.id)).map((n) => n.competitorId),
    [defeatedLadderNodeIds]
  );
  const isInspecting = gameState === 'PLAYING' && awaitingFlush && !isFlushing;
  const inspectedRecord = lastSnipRecord;
  const inspectedLengthCm = inspectedRecord ? inspectedRecord.lengthCm : lengthCm;
  const inspectedScore = inspectedRecord
    ? inspectedRecord.totalPoints
    : isSnapped
      ? Math.max(0, Math.round(lengthCm * 4))
      : liveProjectedScore;
  // Judge Verdict calculated before flushing so player inspects the specimen & result first
  let judgeGrade = 'B';
  let judgeHeadline = 'Specimen Ready';
  let judgeSubtext = '';
  let judgeWon = true;
  if (gameMode === 'TOURNAMENT') {
    const opp = competitors[0];
    // Hold win/loss verdict until all 3 judges raise their scorecards after the flush
    judgeWon = true;
    if (inspectedRecord?.snapped) {
      judgeGrade = '!';
      judgeHeadline = 'Specimen Snapped · Present to Judges';
      judgeSubtext = `vs ${opp?.name || 'Rival'} · Flush to reveal scorecards`;
    } else if (inspectedRecord?.droppedEarly) {
      judgeGrade = '?';
      judgeHeadline = 'Dropped Early · Present to Judges';
      judgeSubtext = `vs ${opp?.name || 'Rival'} · Flush to reveal scorecards`;
    } else {
      judgeGrade = '?';
      judgeHeadline = 'Specimen Ready · Present to Judges';
      judgeSubtext = `vs ${opp?.name || 'Rival'} · ${boutNgxActive ? '3 judges + alien guests' : '3 Olympic judges'} score after flush`;
    }
  } else {
    const errCm = inspectedRecord?.precisionErrorCm ?? Math.abs(inspectedLengthCm - precisionTargetCm);
    const passed = !!inspectedRecord?.precisionPassed && !inspectedRecord?.snapped;
    judgeWon = passed;
    if (inspectedRecord?.snapped) {
      judgeGrade = 'F';
      judgeHeadline = 'Specimen Snapped';
      judgeSubtext = `Target was ${precisionTargetCm.toFixed(1)} cm`;
    } else {
      judgeGrade =
        inspectedRecord?.goldenAscended || errCm <= 0.3
          ? 'S+'
          : errCm <= 0.8
            ? 'A+'
            : errCm <= 1.8
              ? 'A'
              : passed
                ? 'B'
                : 'C';
      judgeHeadline = passed
        ? errCm <= 0.3
          ? 'Bullseye Calibration!'
          : 'Target Sightline Cleared!'
        : 'Missed Judge Tolerance (±3.5 cm)';
      judgeSubtext = `Line ${precisionTargetCm.toFixed(1)} cm · Delta ±${errCm.toFixed(2)} cm`;
    }
  }
  const activeBottomTab =
    gameState === 'CHARACTER_SELECT'
      ? 'roster'
      : gameState === 'SELECT_DIET'
        ? 'menu'
        : gameState === 'TOURNAMENT_LADDER'
          ? 'map'
          : gameState === 'PLAYING'
            ? 'shit'
            : null;
  // Modals download the first time they're opened, then stay mounted
  if (showHelp && !helpOpened) {
    setHelpOpened(true);
  }
  if (showHallOfFame && !hallOpened) {
    setHallOpened(true);
  }
  if (showInspectModal && !inspectOpened) {
    setInspectOpened(true);
  }
  if (pendingJudgeBout && !judgesOpened) {
    setJudgesOpened(true);
  }
  const isLanding = gameState === 'LANDING';
  const showAppNav =
    !isLanding && gameState !== 'PLAYING' && gameState !== 'TOURNAMENT_WIN' && gameState !== 'ROUND_SUMMARY';
  // Work out the slide direction as the screen changes
  if (gameState !== previousGameState) {
    setPreviousGameState(gameState);
    setSlideDirection(
      nextSlideRef.current ?? (screenOrder(gameState) < screenOrder(previousGameState) ? 'back' : 'forward')
    );
    nextSlideRef.current = null;
  }
  return (
    <div
      className={`relative min-h-screen overflow-x-clip flex flex-col bg-[#f3e9d2] text-[#2b211c] ${showAppNav ? 'pb-20' : ''} ${gameState === 'PLAYING' ? 'bout-screen' : ''}`}
    >
      {isLanding && (
        <LaunchSplashScreen
          continueLabel={
            isNewClimb
              ? 'PLAY — New climb: Who first'
              : hasPlayed
                ? `CONTINUE — ${activePlayerSkin.name} vs ${ALL_COMPETITORS[activeLadderNode.competitorId].name} · ${activeLadderNode.shortStopLabel}`
                : undefined
          }
          onEnter={() => {
            setMealReturnTo('conveyor');
            setWhoBackTarget(null);
            setGameState(hasPlayed && !isNewClimb ? 'TOURNAMENT_LADDER' : 'CHARACTER_SELECT');
          }}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          ngxOwned={ngxOwned}
          ngxOn={ngxOn}
          onToggleNgx={handleToggleNgx}
          onOpenHelp={() => setShowHelp(true)}
          returning={hasPlayed && !isNewClimb}
          currentFighterName={activePlayerSkin.name}
          currentFighterCardSrc={ROSTER_CARDS[activePlayerSkin.id]}
          climbProgress={
            TOURNAMENT_LADDER_NODES.length ? defeatedLadderNodeIds.length / TOURNAMENT_LADDER_NODES.length : 0
          }
        />
      )}
      <MallRestroomBackdrop
        dimmed={!isLanding && gameState !== 'CHARACTER_SELECT'}
        golden={gameState === 'PLAYING' && !!boutNode.goldenToilet}
      />
      {!isLanding && gameState !== 'PLAYING' && gameState !== 'TOURNAMENT_WIN' && (
        <TopNavBar
          ngxOwned={ngxOwned}
          ngxOn={ngxOn}
          onToggleNgx={handleToggleNgx}
          ngxToggleLocked={boutInProgress}
          gameState={gameState}
          onGoHome={() => {
            clearMatchTimers();
            sounds.playPlonkTransition(0.68);
            setGameState('LANDING');
          }}
          onOpenHelp={() => setShowHelp(true)}
          onOpenRecords={() => setShowHallOfFame(true)}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
        />
      )}
      <main
        key={gameState}
        className={`${slideDirection === 'back' ? 'conveyor-slide-back' : 'conveyor-slide'} relative z-10 flex-1 max-w-6xl lg:max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col justify-center ${gameState === 'PLAYING' ? 'max-sm:min-h-0 max-sm:px-2 max-sm:py-2 max-sm:overflow-y-auto max-sm:overscroll-none' : ''}`}
      >
        {gameState === 'CHARACTER_SELECT' && (
          <div className="w-full py-1 sm:py-2 animate-panel-pop">
            {isNewClimb && (
              <div className="mb-2 rounded-xl border-2 border-[#a88227] bg-gradient-to-b from-[#fff3c4] to-[#f2d672] px-3.5 py-2 text-center font-display font-black text-[#5c4206]">
                New climb — Who → Eat → Where → Shit
              </div>
            )}
            <PageBoundary fallback={<ScreenLoading />}>
              <CharacterSelectList
                playerSkinId={playerSkinId}
                onSelectPlayerSkin={handleSelectPlayerSkin}
                confirmLabel="LOCK IN & OPEN EAT MENU"
                ngxVersion={ngxVersion}
                backLabel={SCREEN_LABELS[whoBackTarget ?? whoBackState(mealReturnTo)] ?? 'Door'}
                onBack={() => {
                  sounds.playPlonkTransition(0.68);
                  const target = whoBackTarget ?? whoBackState(mealReturnTo);
                  setWhoBackTarget(null);
                  goBackTo(target);
                }}
                onConfirm={() => {
                  setWhoBackTarget(null);
                  if (climbComplete) {
                    setDefeatedLadderNodeIds([]);
                    setSelectedLadderNodeId(TOURNAMENT_LADDER_NODES[0].id);
                    setScoutedNodeId(null);
                  }
                  setGameState('SELECT_DIET');
                }}
              />
            </PageBoundary>
          </div>
        )}
        {gameState === 'SELECT_DIET' && (
          <PageBoundary fallback={<ScreenLoading />}>
            <DietSelector
              gameMode={gameMode}
              playerSkinId={playerSkinId}
              mealSelection={mealSelection}
              mealProfile={selectedDiet}
              effectiveStats={effectiveStats}
              onUpdateSelection={handleUpdateMealSelection}
              isMidRound={mealReturnTo === 'match'}
              backLabel={mealBackLabel(mealReturnTo)}
              focusedCourse={focusedCourse}
              onFocusedCourseChange={setFocusedCourse}
              onChangeFighter={() => {
                sounds.playClick();
                setWhoBackTarget('SELECT_DIET');
                goBackTo('CHARACTER_SELECT');
              }}
              onOpenInspect={() => {
                sounds.playClick();
                setShowInspectModal(true);
              }}
              onConfirm={() => {
                sounds.playClick();
                if (mealReturnTo !== 'match') {
                  setGameMode('TOURNAMENT');
                }
                setGameState(mealReturnTo === 'match' ? 'PLAYING' : 'TOURNAMENT_LADDER');
              }}
              onBack={() => {
                sounds.playClick();
                goBackTo(mealBackState(mealReturnTo));
              }}
              nextOpponent={gameMode === 'TOURNAMENT' ? activeOpponent : undefined}
              ngxVersion={ngxVersion}
            />
          </PageBoundary>
        )}
        {gameState === 'TOURNAMENT_LADDER' && (
          <PageBoundary fallback={<ScreenLoading />}>
            <TournamentLadder
              mealProfile={selectedDiet}
              playerSkinId={playerSkinId}
              defeatedNodeIds={defeatedLadderNodeIds}
              selectedNodeId={activeLadderNode.id}
              lastBoutBanner={lastBoutBanner}
              bestLengthCm={bestLengthRecord}
              bestScorePts={bestScoreRecord}
              hasGoldAward={hasGoldAward}
              tournamentsWon={tournamentsWon}
              ngxVersion={ngxVersion}
              scoutedNodeId={scoutedNodeId}
              onScoutNode={setScoutedNodeId}
              notice={ladderNotice ?? ladderStatusNotice}
              onChangeWho={() => {
                sounds.playPlonkTransition(0.68);
                setMealReturnTo('ladder');
                setWhoBackTarget('TOURNAMENT_LADDER');
                goBackTo('CHARACTER_SELECT');
              }}
              onSelectNode={(id) => setSelectedLadderNodeId(id)}
              onFightChallenger={(node) => {
                setSelectedLadderNodeId(node.id);
                handleConfirmDiet(node);
              }}
              onCustomizeFighter={() => {
                sounds.playPlonkTransition(0.68);
                setMealReturnTo('ladder');
                goBackTo('SELECT_DIET');
              }}
              onResetLadder={() => {
                sounds.playClick();
                setDefeatedLadderNodeIds([]);
                setSelectedLadderNodeId(TOURNAMENT_LADDER_NODES[0].id);
                setScoutedNodeId(null);
                setLastBoutBanner(null);
              }}
              onBack={() => {
                sounds.playPlonkTransition(0.68);
                setMealReturnTo('conveyor');
                goBackTo('SELECT_DIET');
              }}
            />
          </PageBoundary>
        )}
        {gameState === 'PLAYING' && (
          <div className="card-frame space-y-2 max-w-6xl mx-auto w-full p-2.5 sm:p-4 max-sm:my-auto max-sm:flex max-sm:flex-col max-sm:shrink-0 max-sm:h-full max-sm:min-h-[530px] max-sm:max-h-[800px]">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 bg-[#fffaf0] rounded-[10px] border-2 border-[#c9973f] shadow-[inset_0_0_0_2px_#c0392b,0_4px_0_rgba(74,46,32,0.22)]">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={
                    gameMode === 'TOURNAMENT'
                      ? () => {
                          clearMatchTimers();
                          setIsPushing(false);
                          setIsFarting(false);
                          isFartingRef.current = false;
                          setGameState('TOURNAMENT_LADDER');
                        }
                      : handleMainMenu
                  }
                  title={gameMode === 'TOURNAMENT' ? 'Back to Food Court Map' : 'Back to Main Menu'}
                  className="plaque-btn min-h-[44px] px-2.5 text-xs font-bold text-[#2b211c] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{gameMode === 'TOURNAMENT' ? 'Map' : 'Menu'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenMealProfile}
                  title={`Meal & Skin: ${activePlayerSkin.name} · ${selectedDiet.name}`}
                  className="min-h-[44px] px-2 sm:px-2.5 text-xs font-bold text-[#2b211c] bg-[#f6e59d] hover:bg-[#f9ecae] border-2 border-[#6a5649] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                >
                  <PlayerSkinAvatar
                    skinId={activePlayerSkin.id}
                    isPushing={isPushing}
                    isFarting={isFarting}
                    className="w-5 h-5 shrink-0"
                  />
                  <span className="hidden sm:inline-flex items-center -space-x-1">
                    <MealComponentIcon itemId={selectedDiet.main.id} className="w-4 h-4 shrink-0" />
                    <MealComponentIcon itemId={selectedDiet.drink.id} className="w-4 h-4 shrink-0" />
                    <MealComponentIcon itemId={selectedDiet.side.id} className="w-4 h-4 shrink-0" />
                  </span>
                  <span
                    className={`max-w-[42px] sm:max-w-[140px] text-left text-[10px] leading-[1.1] sm:text-xs sm:truncate ${gameMode === 'PRECISION_SNIP' ? 'hidden sm:inline' : ''}`}
                  >
                    {activePlayerSkin.name}
                  </span>
                </button>
                <div className="min-w-0 text-xs font-mono text-[#5c4a40] sm:truncate pl-0.5">
                  {gameMode === 'TOURNAMENT' ? (
                    <>
                      <strong className="text-[#a84234] max-[359px]:hidden">R{boutNode.tier + 1}/4</strong>
                      {/* Below lg the rival's name is in the bar right underneath */}
                      <span className="hidden sm:inline mx-1">·</span>
                      <span className="hidden sm:inline text-[#2b211c] font-semibold">
                        {'vs '}
                        {activeOpponent.name}
                      </span>
                    </>
                  ) : (
                    <strong className="hidden sm:inline text-[#a84234]">
                      {'Target '}
                      {precisionTargetCm.toFixed(1)}
                      {' cm'}
                    </strong>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {gameMode === 'PRECISION_SNIP' && (
                  <button
                    type="button"
                    onClick={handleRetryStage}
                    className="min-h-[44px] px-2.5 text-xs font-bold text-[#6e1f14] bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">New Line</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleSound}
                  aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  title={soundEnabled ? 'Mute [M]' : 'Unmute [M]'}
                  className="plaque-btn min-h-[44px] px-2.5 text-xs font-bold text-[#2b211c] rounded-lg transition-colors cursor-pointer inline-flex items-center shrink-0"
                >
                  {soundEnabled ? (
                    <Volume2Icon className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeXIcon className="w-3.5 h-3.5 text-[#7c695d]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDiet}
                  title="Restart [R]"
                  className="plaque-btn min-h-[44px] px-2.5 text-xs font-bold text-[#2b211c] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Restart</span>
                </button>
              </div>
            </div>
            <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-1.5 bg-[#fffaf0] rounded-[10px] border-2 border-[#c9973f] text-xs font-mono tabular-nums shadow-[0_4px_0_rgba(74,46,32,0.22)]">
              {gameMode === 'TOURNAMENT' && competitors[0] ? (
                <>
                  <span className="truncate font-sans font-bold text-[#2b211c] inline-flex items-center gap-1.5">
                    <RivalAvatar competitorId={competitors[0].id} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{competitors[0].name}</span>
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {competitors[0].currentLength.toFixed(1)}
                    {' cm ·'}{' '}
                    <span
                      className={
                        competitors[0].status === 'snapped'
                          ? 'text-[#b4362a]'
                          : competitors[0].status === 'snipped'
                            ? 'text-[#2c6b3f]'
                            : 'text-[#a84234]'
                      }
                    >
                      {competitors[0].status}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="font-sans font-bold text-[#5c4a40]">Projected Score</span>
                  <span className="font-black text-[#a84234] inline-flex items-center gap-1">
                    <span>
                      {isSnapped
                        ? Math.max(0, Math.round(lengthCm * 4)).toLocaleString()
                        : liveProjectedScore.toLocaleString()}{' '}
                      pts
                    </span>
                    {isGoldenAscendedLive && <CrownGoldIcon className="w-3.5 h-3.5" />}
                  </span>
                </>
              )}
            </div>
            <div className="max-sm:flex-1 max-sm:min-h-0 max-sm:flex max-sm:flex-col sm:grid grid-cols-1 lg:grid-cols-12 gap-3 items-start max-sm:items-stretch">
              <div className="lg:col-span-8 space-y-2 max-sm:flex-1 max-sm:min-h-0 max-sm:flex max-sm:flex-col">
                {/* On phones the bowl takes whatever height is left, and the panel under it never changes size */}
                <div className="relative max-sm:flex-1 max-sm:min-h-0 sm:h-[450px] w-full">
                  <div className="absolute inset-0">
                    <PageBoundary fallback={<StallLoading />}>
                      <PoopLogCanvas
                        gameMode={gameMode}
                        playerSkinId={playerSkinId}
                        lengthCm={lengthCm}
                        weightGrams={weightGrams}
                        maxWaterDepthCm={waterDepth}
                        precisionTargetCm={precisionTargetCm}
                        girthScale={effectiveStats.girthScale}
                        tension={tension}
                        isPushing={isPushing}
                        isFarting={isFarting}
                        isSnipping={isSnipping}
                        isSnapped={isSnapped}
                        isFlushing={isFlushing}
                        isInspecting={isInspecting}
                        inspectZoom={inspectZoom}
                        showRuler={showRuler}
                        measuredLengthCm={inspectedLengthCm}
                        droppedEarly={droppedEarly}
                        expression={expression}
                        cleanCut={cleanCut}
                        qualityScore={qualityScore}
                        qualityTier={qualityTier}
                        isGoldenAscended={isGoldenAscendedLive}
                        goldenToilet={gameMode === 'TOURNAMENT' && !!boutNode.goldenToilet}
                        dietId={selectedDiet.id}
                        mealMainId={selectedDiet.main.id}
                        mealDrinkId={selectedDiet.drink.id}
                        mealSideId={selectedDiet.side.id}
                        specimenColors={selectedDiet.specimenColors}
                        lastSmackTimestamp={lastSmackTimestamp}
                        lastSmackSide={lastSmackSide}
                        lastSmackBonus={lastSmackBonus}
                        lastShartTimestamp={lastShartTimestamp}
                        onSmackBum={handleSmackBum}
                        onPushStart={handlePushStart}
                        onPushEnd={handlePushEnd}
                        onFlushClick={handleTriggerFlush}
                        onFlushComplete={handleFlushComplete}
                      />
                    </PageBoundary>
                  </div>
                  {gameMode === 'TOURNAMENT' && (
                    <CourtCrowd
                      opponentId={boutNode.competitorId}
                      beatenIds={beatenRivalIds}
                      tier={boutNode.tier}
                      tension={tension}
                      lastSmackTimestamp={lastSmackTimestamp}
                      lastSmackBonus={lastSmackBonus}
                      lastShartTimestamp={lastShartTimestamp}
                      passedRival={
                        (competitors[0]?.status === 'snipped' || competitors[0]?.status === 'snapped') &&
                        lengthCm > competitors[0].currentLength
                      }
                      outcome={isSnapped ? 'snapped' : droppedEarly ? 'dropped' : cleanCut ? 'clean' : null}
                      qualityTier={qualityTier}
                      away={isInspecting || isFlushing}
                    />
                  )}
                  {tension > 65 && !isSnipping && !isSnapped && !isFlushing && (
                    <div
                      className="absolute inset-0 pointer-events-none rounded-2xl transition-opacity duration-150"
                      style={{
                        boxShadow: `inset 0 0 46px rgba(225, 29, 72, ${Math.min(0.65, (tension - 65) / 48)})`
                      }}
                    />
                  )}
                  {startCountdown > 0 && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                      <div
                        key={startCountdown}
                        className="text-7xl sm:text-8xl font-display font-black text-[#fffaf0] drop-shadow-[0_4px_0_#2b211c] animate-panel-pop"
                      >
                        {startCountdown}
                      </div>
                    </div>
                  )}
                  {gameMode === 'TOURNAMENT' && boutNode.goldenToilet && (
                    <div className="golden-banner absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-gradient-to-b from-[#fff3c4] to-[#f2d672] border-2 border-[#a88227] text-[10px] font-mono font-black tracking-wide text-[#5c4206] pointer-events-none">
                      ◆ GOLDEN BOWL +10%
                    </div>
                  )}
                  {isInspecting && (
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#faf3e6]/92 border border-[#5a463a] text-[10px] font-mono font-semibold text-[#2b211c] pointer-events-none shadow-[0_4px_0_rgba(74,46,32,0.22)]">
                      Drag to pan · Tap log to poke
                    </div>
                  )}
                  {waterRemaining <= 8 && !isSnapped && !isSnipping && (
                    <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl bg-[#f3a69b] border-2 border-[#5c231c] text-[#2b120e] font-mono font-bold text-[11px] shadow-md flex items-center gap-1 z-20 whitespace-nowrap">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>WATER DANGER · SNIP!</span>
                    </div>
                  )}
                  {(cleanCut || droppedEarly) && !awaitingFlush && !isFlushing && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                      <div
                        className={`px-4 py-2.5 bg-[#faf3e6]/95 rounded-2xl shadow-[0_4px_0_rgba(74,46,32,0.22),0_12px_24px_rgba(74,46,32,0.22)] border-2 text-center animate-panel-pop ${droppedEarly && !(gameMode === 'PRECISION_SNIP' && livePrecisionErr <= 3.5) ? 'border-[#b4362a]' : 'border-[#2c6b3f]'}`}
                      >
                        <div
                          className={`text-base sm:text-lg font-display font-black uppercase ${droppedEarly && !(gameMode === 'PRECISION_SNIP' && livePrecisionErr <= 3.5) ? 'text-[#b4362a]' : 'text-[#2c6b3f]'}`}
                        >
                          {droppedEarly
                            ? gameMode === 'PRECISION_SNIP' && livePrecisionErr <= 3.5
                              ? 'Daredevil Slap-Drop!'
                              : 'Dropped Early!'
                            : 'Clean Snip!'}
                        </div>
                        <div className="text-xs font-mono font-bold tabular-nums text-[#2b211c]">
                          {gameMode === 'PRECISION_SNIP'
                            ? `${lengthCm.toFixed(1)} cm (±${livePrecisionErr.toFixed(2)} cm)`
                            : `${lengthCm.toFixed(1)} cm · ${Math.round(weightGrams)}g`}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <PageBoundary fallback={<PanelLoading />}>
                  <StrainControlPanel
                    gameMode={gameMode}
                    lengthCm={inspectedLengthCm}
                    weightGrams={inspectedRecord ? inspectedRecord.weightGrams : weightGrams}
                    waterRemainingCm={waterRemaining}
                    precisionTargetCm={precisionTargetCm}
                    tension={tension}
                    qualityScore={inspectedRecord?.qualityScore ?? qualityScore}
                    qualityTier={inspectedRecord?.qualityTier ?? qualityTier}
                    isPushing={isPushing}
                    isFarting={isFarting}
                    isPlaying={gameState === 'PLAYING' && !isSnipping && !isSnapped}
                    awaitingFlush={awaitingFlush}
                    isFlushing={isFlushing}
                    isInspecting={isInspecting}
                    inspectZoom={inspectZoom}
                    showRuler={showRuler}
                    onCycleInspectZoom={handleCycleInspectZoom}
                    onToggleRuler={handleToggleRuler}
                    judgeGrade={judgeGrade}
                    judgeHeadline={judgeHeadline}
                    judgeSubtext={judgeSubtext}
                    judgeWon={judgeWon}
                    measuredScore={inspectedScore}
                    isGoldenAscended={
                      gameMode === 'TOURNAMENT'
                        ? false
                        : inspectedRecord
                          ? inspectedRecord.goldenAscended
                          : isGoldenAscendedLive
                    }
                    expression={expression}
                    smackCount={smackCount}
                    smackBonusTotal={smackBonusTotal}
                    smackDropRiskPct={smackDropRiskPct}
                    smackRewardPreview={smackRewardPreview}
                    onPushStart={handlePushStart}
                    onPushEnd={handlePushEnd}
                    onFartStart={handleFartStart}
                    onFartEnd={handleFartEnd}
                    onSmackBum={() => handleSmackBum()}
                    onSnip={handleSnip}
                    onFlush={handleTriggerFlush}
                  />
                </PageBoundary>
              </div>
              <div className="hidden lg:flex lg:col-span-4 flex-col space-y-2.5">
                <div
                  className={`p-3.5 rounded-2xl border-2 space-y-2 transition-colors shadow-sm ${isGoldenAscendedLive ? 'bg-[#fcf4ce] border-[#6a5624]' : 'plaque-panel'}`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#5c4a40]">
                      {isInspecting ? 'Measured Score' : 'Projected Score'}
                    </span>
                    <span className="text-xs font-mono text-[#a84234] font-bold tabular-nums">
                      {QUALITY_TIERS[qualityTier].multiplier}x Qual
                      {effectiveStats.scoreMult === 1
                        ? ''
                        : ` · ${effectiveStats.scoreMult.toFixed(2)}x Mult`}
                    </span>
                  </div>
                  <div className="text-2xl font-black font-mono text-[#2b211c] tabular-nums">
                    {inspectedScore.toLocaleString()}{' '}
                    <span className="text-xs font-bold text-[#a84234]">pts</span>
                  </div>
                  <div className="pt-2 border-t border-[#d4c3aa] flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 ${isGoldenAscendedLive ? 'font-bold text-[#8a5d10]' : 'text-[#5c4a40]'}`}
                    >
                      {isGoldenAscendedLive ? (
                        <>
                          <CrownGoldIcon className="w-3.5 h-3.5" />
                          <span>Top 10% Gold Active</span>
                        </>
                      ) : (
                        '24K Gold (Top 10%)'
                      )}
                    </span>
                    <span className="font-bold text-[#2b211c]">
                      {goldenScoreThreshold.toLocaleString()}
                      {' pts'}
                    </span>
                  </div>
                </div>
                {gameMode === 'TOURNAMENT' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#5c4a40] px-1">
                      <span className="font-bold text-[#2b211c]">Opponent</span>
                      <span className="font-mono font-semibold">{boutNode.arenaName}</span>
                    </div>
                    {competitors.map((comp) => (
                      <CompetitorStallCard key={comp.id} competitor={comp} />
                    ))}
                  </div>
                ) : (
                  <div className="card-frame-sm p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#6e1f14]">
                      <span>Judge Target Spec</span>
                      <span className="font-mono tabular-nums">Pass ±3.5 cm</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-xs border-t border-[#c9973f] pt-2">
                      <div>
                        <span className="text-[10px] font-sans font-semibold text-[#5c4a40] block">
                          Target
                        </span>
                        <span className="text-base font-black text-[#2b211c]">
                          {precisionTargetCm.toFixed(1)}
                          {' cm'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans font-semibold text-[#5c4a40] block">
                          Delta
                        </span>
                        <span
                          className={`text-base font-black ${livePrecisionErr <= 0.8 ? 'text-[#2c6b3f]' : lengthCm > precisionTargetCm ? 'text-[#b4362a]' : 'text-[#1d5c7a]'}`}
                        >
                          {lengthCm >= precisionTargetCm ? '+' : '-'}
                          {livePrecisionErr.toFixed(1)}
                          {' cm'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleOpenMealProfile}
                  className="plaque-panel w-full p-3 hover:border-[#452923] rounded-2xl text-xs text-left space-y-1.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-[#2b211c] flex items-center gap-1.5 min-w-0">
                      <PlayerSkinAvatar
                        skinId={activePlayerSkin.id}
                        isPushing={isPushing}
                        isFarting={isFarting}
                        className="w-7 h-7 shrink-0"
                      />
                      <span className="inline-flex items-center -space-x-1 shrink-0">
                        <MealComponentIcon itemId={selectedDiet.main.id} className="w-4 h-4" />
                        <MealComponentIcon itemId={selectedDiet.drink.id} className="w-4 h-4" />
                        <MealComponentIcon itemId={selectedDiet.side.id} className="w-4 h-4" />
                      </span>
                      <span className="truncate">
                        {activePlayerSkin.name}
                        {' · '}
                        {selectedDiet.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[#a84234] shrink-0">Menu</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#5c4a40]">{selectedDiet.perkSummary}</div>
                </button>
              </div>
            </div>
          </div>
        )}
        {gameState === 'TOURNAMENT_WIN' && ceremony && ceremonyPlaying && (
          <PageBoundary fallback={<ScreenLoading />}>
            <MedalCeremony
              details={ceremony}
              onDone={handleCeremonyDone}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
            />
          </PageBoundary>
        )}
        {gameState === 'TOURNAMENT_WIN' && !(ceremony && ceremonyPlaying) && (
          <div className="card-frame max-w-md mx-auto w-full text-center space-y-5 p-6 sm:p-8">
            <div className="flex justify-center gap-2" aria-hidden="true">
              <span className="gold-seal">◆</span>
              <span className="gold-seal">◆</span>
              <span className="gold-seal">◆</span>
            </div>
            <div className="flex justify-center">
              <TrophyPlungerIcon className="w-16 h-16" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-mono font-bold text-[#a84234]">Sanctioned Circuit Complete</div>
              <h2 className="name-treatment text-4xl">Championship Secured</h2>
              <p className="text-xs text-[#5c4a40]">
                Cleared every sanctioned venue and outlasted Sir FlusheLot in the final bout.
              </p>
            </div>
            <div className="py-3 border-y border-[#cbb89e] font-mono tabular-nums bg-[#f6e59d]/50 rounded-xl">
              <div className="text-xs font-semibold text-[#5c4a40]">Championships Held</div>
              <div className="text-4xl font-black font-mono tabular-nums text-[#c9973f]">
                {tournamentsWon}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={() => handleStartMatch('TOURNAMENT', true)}
                className="plaque-btn-coral min-h-[48px] px-6 rounded-xl font-display font-bold tracking-wide text-[#231714] transition-[transform,opacity,background-color,border-color,filter] cursor-pointer text-base"
              >
                PLAY AGAIN — Where
              </button>
              <button
                type="button"
                onClick={handleMainMenu}
                className="plaque-btn min-h-[48px] px-6 rounded-xl font-bold text-[#2b211c] transition-[transform,opacity,background-color,border-color,filter] cursor-pointer text-sm"
              >
                Main Menu
              </button>
            </div>
            {ceremony && (
              <button
                type="button"
                onClick={() => setCeremonyPlaying(true)}
                className="min-h-[44px] px-4 text-xs font-mono font-bold underline text-[#8f3828] cursor-pointer"
              >
                Watch the ceremony again
              </button>
            )}
          </div>
        )}
      </main>
      {gameState === 'ROUND_SUMMARY' && (
        <PageBoundary fallback={<ModalLoading />} resetKey={gameState}>
          <ScoreRevealCardModal
            playerRecord={lastSnipRecord}
            onRetry={handleRetryStage}
            onMainMenu={handleMainMenu}
          />
        </PageBoundary>
      )}
      {judgesOpened && (
        <PageBoundary fallback={<ModalLoading />} resetKey={pendingJudgeBout}>
          <JudgesScorecardModal
            evaluation={pendingJudgeBout?.evaluation ?? null}
            boutPoints={pendingJudgeBout?.record?.totalPoints ?? 0}
            isFinalBoss={
              !!(
                pendingJudgeBout?.node.isBoss ||
                (pendingJudgeBout && pendingJudgeBout.node.nextIds.length === 0)
              )
            }
            nextStopLabel={
              pendingJudgeBout?.node.nextIds[0]
                ? TOURNAMENT_LADDER_NODES.find((n) => n.id === pendingJudgeBout.node.nextIds[0])
                    ?.shortStopLabel
                : undefined
            }
            onAdvanceOnWin={() => settleBout('next')}
            onRematchOnLoss={() => settleBout('rematch')}
            onReturnToMapOnLoss={() => settleBout('next')}
            onChangeLoadout={() => settleBout('loadout')}
            portraitSync={portraitSync}
            fighterName={activePlayerSkin.name}
            fighterCardSrc={ROSTER_CARDS[activePlayerSkin.id]}
          />
        </PageBoundary>
      )}
      {helpOpened && (
        <PageBoundary fallback={<ModalLoading />} resetKey={showHelp}>
          <HowToPlayModal isOpen={showHelp} onClose={() => setShowHelp(false)} />
        </PageBoundary>
      )}
      {hallOpened && (
        <PageBoundary fallback={<ModalLoading />} resetKey={showHallOfFame}>
          <HallOfFameModal
            isOpen={showHallOfFame}
            onClose={() => setShowHallOfFame(false)}
            bestRecords={bestRecords}
            unlockedAchievementIds={unlockedAchievementIds}
            tournamentsWon={tournamentsWon}
            activeSkin={activePlayerSkin}
            onEditLoadout={() => {
              setShowHallOfFame(false);
              if (gameState === 'TOURNAMENT_LADDER') {
                setMealReturnTo('ladder');
              }
              setWhoBackTarget(
                gameState === 'SELECT_DIET' || gameState === 'TOURNAMENT_LADDER' ? gameState : null
              );
              handleOpenMealProfile('skin');
            }}
            onClearRecords={() => {
              setBestRecords([]);
              try {
                localStorage.removeItem('msa_records');
              } catch {
                // ignore
              }
            }}
          />
        </PageBoundary>
      )}
      {inspectOpened && (
        <PageBoundary fallback={<ModalLoading />} resetKey={showInspectModal}>
          <SpecimenInspectModal
            isOpen={showInspectModal}
            onClose={() => setShowInspectModal(false)}
            mealProfile={selectedDiet}
            playerSkinId={playerSkinId}
            latestRecord={lastSnipRecord || bestRecords[0] || null}
            onSelectStarter={(sideId) => {
              clearStashedPicks();
              sounds.playMealSelect('side', sideId);
              triggerHaptic([14]);
              const next = {
                ...mealSelection,
                sideId
              };
              setMealSelection(next);
              saveMealSelection(next);
            }}
            onEditLoadout={handleOpenMealProfile}
            onStartPrecisionTrial={() => handleStartMatch('PRECISION_SNIP')}
          />
        </PageBoundary>
      )}
      {showAppNav && (
        <BottomNavBar
          activeTab={activeBottomTab}
          dimmed={showInspectModal}
          onSelectRoster={() => {
            sounds.playPlonkTransition(0.68);
            setShowInspectModal(false);
            setShowHallOfFame(false);
            if (gameState === 'TOURNAMENT_LADDER') {
              setMealReturnTo('ladder');
            }
            setWhoBackTarget(
              gameState === 'SELECT_DIET' || gameState === 'TOURNAMENT_LADDER' ? gameState : null
            );
            goBackTo('CHARACTER_SELECT');
          }}
          onSelectMenu={() => {
            clearMatchTimers();
            sounds.playPlonkTransition(0.68);
            setShowInspectModal(false);
            setShowHallOfFame(false);
            setMealReturnTo('conveyor');
            goBackTo('SELECT_DIET');
          }}
          onSelectMap={() => {
            clearMatchTimers();
            sounds.playPlonkTransition(0.68);
            setShowInspectModal(false);
            setShowHallOfFame(false);
            setGameMode('TOURNAMENT');
            setGameState('TOURNAMENT_LADDER');
          }}
        />
      )}
    </div>
  );
}
