import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  RotateCcw,
  AlertTriangle,
  Target,
  ArrowLeft,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  GameMode,
  GameState,
  PoopExpression,
  PoopQualityTier,
  Competitor,
  ComposedMealProfile,
  MealCategory,
  MealSelection,
  PlayerSkinId,
  SnipRecord,
  LadderNode,
  JudgesEvaluationResult
} from './types/game';
import {
  ALL_COMPETITORS,
  TOURNAMENT_LADDER_NODES,
  ROSTER_CARD_ART,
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
import { checkNgxOwned, PortraitSync, saveBoutToPortrait } from './utils/portrait';
import { evaluateChampionBoutWithJudges, rollGuestJudges } from './utils/judgesScoring';
import {
  forgetStashedPicks,
  hasNgxPicks,
  loadNgxOn,
  loadNgxOwned,
  NGX_PREVIEW_BUILD,
  restoreNgxPicks,
  saveNgxOn,
  stashNgxPicks
} from './utils/ngx';
import {
  clearRecords,
  loadAchievements,
  loadDefeatedNodes,
  loadHasPlayed,
  loadNewClimb,
  loadRecords,
  loadSelectedNode,
  loadSoundEnabled,
  loadTrophies,
  markClimbWon,
  markPlayed,
  saveAchievementIds,
  saveDefeatedNodes,
  saveRecords,
  saveSelectedNode,
  saveSoundEnabled,
  saveTrophies
} from './utils/saveData';
import {
  belongsInHistory,
  BoutExit,
  DietReturn,
  eatBackTarget,
  openStops,
  safeHistoryTarget,
  settleBout,
  STEP_LABELS,
  stepOrder,
  whoBackTarget
} from './utils/flow';
import {
  lazyScreen,
  LazyScreen,
  loadWithRetry,
  ModalLoading,
  PanelLoading,
  ScreenLoading,
  StageLoading
} from './components/LazyScreen';
import { TopNavBar } from './components/TopNavBar';
import { CompetitorStallCard } from './components/CompetitorStallCard';
import type { LastBoutBanner } from './components/TournamentLadder';
import { BottomNavBar, BottomNavTab } from './components/BottomNavBar';
import { LaunchSplashScreen } from './components/LaunchSplashScreen';
import {
  CrownGoldIcon,
  TrophyPlungerIcon,
  MealComponentIcon,
  PlayerSkinAvatar,
  RivalAvatar
} from './components/GameIcons';
import { MallRestroomBackdrop } from './components/MallRestroomBackdrop';

// Each screen is its own download. The next one along is fetched while you read this one.
const loadCharacterSelectList = () => import('./components/CharacterSelectList');
const loadDietSelector = () => import('./components/DietSelector');
const loadTournamentLadder = () => import('./components/TournamentLadder');
const loadPoopLogCanvas = () => import('./components/PoopLogCanvas');
const loadStrainControlPanel = () => import('./components/StrainControlPanel');
const loadScoreRevealCardModal = () => import('./components/ScoreRevealCardModal');
const loadJudgesScorecardModal = () => import('./components/JudgesScorecardModal');
const loadHowToPlayModal = () => import('./components/HowToPlayModal');
const loadHallOfFameModal = () => import('./components/HallOfFameModal');
const loadSpecimenInspectModal = () => import('./components/SpecimenInspectModal');

const CharacterSelectList = lazyScreen(loadCharacterSelectList, (m) => m.CharacterSelectList);
const DietSelector = lazyScreen(loadDietSelector, (m) => m.DietSelector);
const TournamentLadder = lazyScreen(loadTournamentLadder, (m) => m.TournamentLadder);
const PoopLogCanvas = lazyScreen(loadPoopLogCanvas, (m) => m.PoopLogCanvas);
const StrainControlPanel = lazyScreen(loadStrainControlPanel, (m) => m.StrainControlPanel);
const ScoreRevealCardModal = lazyScreen(loadScoreRevealCardModal, (m) => m.ScoreRevealCardModal);
const JudgesScorecardModal = lazyScreen(loadJudgesScorecardModal, (m) => m.JudgesScorecardModal);
const HowToPlayModal = lazyScreen(loadHowToPlayModal, (m) => m.HowToPlayModal);
const HallOfFameModal = lazyScreen(loadHallOfFameModal, (m) => m.HallOfFameModal);
const SpecimenInspectModal = lazyScreen(loadSpecimenInspectModal, (m) => m.SpecimenInspectModal);

/** Gold bowls pay 10% more. */
const GOLDEN_BOWL_MULT = 1.1;

const generatePrecisionTarget = () => Number((16 + Math.random() * 20).toFixed(1));

const getPrecisionAccuracyBonus = (errCm: number): number => {
  if (errCm <= 0.3) return 1200;
  if (errCm <= 0.8) return 850;
  if (errCm <= 1.8) return 550;
  if (errCm <= 3.5) return 260;
  return 0;
};

export default function App() {
  // Game Navigation & State (Launch Splash -> Main Menu -> Active Stall / Circuit Map / Precision / Meal & Skin)
  const [gameState, setGameState] = useState<GameState>('LANDING');
  const [gameMode, setGameMode] = useState<GameMode>('TOURNAMENT');
  const [defeatedLadderNodeIds, setDefeatedLadderNodeIds] = useState<string[]>(loadDefeatedNodes);
  const [selectedLadderNodeId, setSelectedLadderNodeId] = useState<string>(loadSelectedNode);
  useEffect(() => saveDefeatedNodes(defeatedLadderNodeIds), [defeatedLadderNodeIds]);
  useEffect(() => saveSelectedNode(selectedLadderNodeId), [selectedLadderNodeId]);
  // 3-2-1 before you can push. 0 means go.
  const [countdown, setCountdown] = useState<number>(0);
  const [hasPlayed, setHasPlayed] = useState<boolean>(loadHasPlayed);
  const [newClimb, setNewClimb] = useState<boolean>(loadNewClimb);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadSoundEnabled);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [showHallOfFame, setShowHallOfFame] = useState<boolean>(false);
  const [showInspectModal, setShowInspectModal] = useState<boolean>(false);

  // NGX only counts when the player owns it AND has it switched on
  const [ngxOwned, setNgxOwned] = useState<boolean>(loadNgxOwned);
  const [ngxOn, setNgxOn] = useState<boolean>(loadNgxOn);
  const ngxActive = ngxOwned && ngxOn;

  // Ask Portrait about the pass on the way in, and again whenever they come back to the
  // tab, so signing in or buying it over there shows up here without a refresh
  useEffect(() => {
    const check = () => {
      void checkNgxOwned().then(setNgxOwned);
    };
    const checkIfVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', checkIfVisible);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', checkIfVisible);
    };
  }, []);

  // Player Profile IS their Character Skin + 3-part Meal (Main + Drink + Side)
  const [savedLoadout] = useState(() => {
    const saved = { skinId: loadSavedPlayerSkin(), meal: loadSavedMealSelection() };
    return (ngxActive ? null : stashNgxPicks(saved)) ?? saved;
  });
  const [playerSkinId, setPlayerSkinId] = useState<PlayerSkinId>(savedLoadout.skinId);
  const activePlayerSkin = useMemo(() => getPlayerSkin(playerSkinId), [playerSkinId]);

  const handleSelectPlayerSkin = useCallback((nextSkinId: PlayerSkinId) => {
    forgetStashedPicks();
    sounds.playClick();
    setPlayerSkinId(nextSkinId);
    savePlayerSkin(nextSkinId);
  }, []);

  const [mealSelection, setMealSelection] = useState<MealSelection>(savedLoadout.meal);
  const selectedDiet: ComposedMealProfile = useMemo(
    () => composeMealProfile(mealSelection),
    [mealSelection]
  );
  const activeAssProfile = useMemo(() => getAssProfile(playerSkinId), [playerSkinId]);
  const effectiveStats = useMemo(
    () => composeEffectiveGameplayStats(selectedDiet, playerSkinId),
    [selectedDiet, playerSkinId]
  );
  // Where Eat was opened from, and which course is open on the menu
  const [dietReturn, setDietReturn] = useState<DietReturn>('conveyor');
  const [focusedCourse, setFocusedCourse] = useState<MealCategory>('side');
  // Where Who was opened from, when it wasn't the normal conveyor
  const [whoReturn, setWhoReturn] = useState<GameState | null>(null);
  const [scoutedNodeId, setScoutedNodeId] = useState<string | null>(null);

  // Which way the screens slide
  const [slideDirection, setSlideDirection] = useState<'forward' | 'back'>('forward');
  const [lastGameState, setLastGameState] = useState<GameState>('LANDING');
  const nextSlideRef = useRef<'forward' | 'back' | null>(null);
  const goBackTo = useCallback((next: GameState) => {
    nextSlideRef.current = 'back';
    setSlideDirection('back');
    setGameState(next);
  }, []);

  const handleUpdateMealSelection = useCallback((next: MealSelection) => {
    forgetStashedPicks();
    sounds.playClick();
    setMealSelection(next);
    saveMealSelection(next);
  }, []);

  const handleOpenMealProfile = useCallback(
    (stepOrEvent?: unknown) => {
      sounds.playPlonkTransition(0.68);
      if (stepOrEvent === 'skin') {
        setGameState('CHARACTER_SELECT');
        return;
      }
      if (gameState === 'PLAYING') {
        setDietReturn('match');
      } else if (gameState !== 'SELECT_DIET' && gameState !== 'CHARACTER_SELECT') {
        setDietReturn('conveyor');
      }
      setGameState('SELECT_DIET');
    },
    [gameState]
  );

  // Player Poop Physics State
  const [lengthCm, setLengthCm] = useState<number>(0);
  const [weightGrams, setWeightGrams] = useState<number>(0);
  const [tension, setTension] = useState<number>(0);
  const [isPushing, setIsPushing] = useState<boolean>(false);
  const [isFarting, setIsFarting] = useState<boolean>(false);
  const [isSnipping, setIsSnipping] = useState<boolean>(false);
  const [isSnapped, setIsSnapped] = useState<boolean>(false);
  const [cleanCut, setCleanCut] = useState<boolean>(false);
  const [expression, setExpression] = useState<PoopExpression>('curious');

  // Smack Bum Risk-Reward State
  const [smackCount, setSmackCount] = useState<number>(0);
  const [smackBonusTotal, setSmackBonusTotal] = useState<number>(0);
  const [lastSmackTimestamp, setLastSmackTimestamp] = useState<number>(0);
  const [lastSmackSide, setLastSmackSide] = useState<'left' | 'right'>('right');
  const [lastSmackBonus, setLastSmackBonus] = useState<number>(0);
  const [lastShartTimestamp, setLastShartTimestamp] = useState<number>(0);
  const [droppedEarly, setDroppedEarly] = useState<boolean>(false);
  const isFartingRef = useRef<boolean>(false);
  const lastShartAtRef = useRef<number>(0);
  // Only release a hold that the keyboard actually started
  const spaceHeldRef = useRef<boolean>(false);
  const fartKeyHeldRef = useRef<boolean>(false);

  // Interactive Flush, Inspection Camera & Vortex States
  const [isFlushing, setIsFlushing] = useState<boolean>(false);
  const [awaitingFlush, setAwaitingFlush] = useState<boolean>(false);
  const [inspectZoom, setInspectZoom] = useState<number>(1.35);
  const [showRuler, setShowRuler] = useState<boolean>(true);

  // Poop Quality Meter & Emotiveness State
  const [qualityScore, setQualityScore] = useState<number>(35);
  const qualityTier = getQualityTier(qualityScore);
  const prevQualityTierRef = useRef<PoopQualityTier>(qualityTier);
  const [emotionsHistory, setEmotionsHistory] = useState<PoopExpression[]>(['curious']);
  const fartVentAccumRef = useRef<number>(0);
  const lastStrainPulseAtRef = useRef<number>(0);
  const [unlockedAchievementIds, setUnlockedAchievementIds] = useState<string[]>(loadAchievements);

  const saveAchievements = useCallback((newIds: string[]) => {
    if (!newIds.length) return;
    setUnlockedAchievementIds((prev) => {
      const merged = Array.from(new Set([...prev, ...newIds]));
      saveAchievementIds(merged);
      return merged;
    });
  }, []);

  // Quality Tier Up Audio Fanfare
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    if (qualityTier !== prevQualityTierRef.current) {
      const tierLevels: Record<PoopQualityTier, number> = {
        coarse: 0,
        smooth: 1,
        artisanal: 2,
        sentient: 3,
        transcendent: 4,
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
  const [precisionTargetCm, setPrecisionTargetCm] = useState<number>(26.0);

  // Competitors in current stage
  const [competitors, setCompetitors] = useState<Competitor[]>([]);

  // Round Results & Records
  const [lastSnipRecord, setLastSnipRecord] = useState<SnipRecord | null>(null);
  const [lastBoutBanner, setLastBoutBanner] = useState<LastBoutBanner | null>(null);
  const [pendingJudgeBout, setPendingJudgeBout] = useState<{
    evaluation: JudgesEvaluationResult;
    node: LadderNode;
    record: SnipRecord | null;
    opponent: Competitor | undefined;
  } | null>(null);
  const lastSnipRecordRef = useRef<SnipRecord | null>(null);
  const competitorsRef = useRef<Competitor[]>([]);
  const gameModeRef = useRef<GameMode>(gameMode);
  gameModeRef.current = gameMode;

  useEffect(() => {
    competitorsRef.current = competitors;
  }, [competitors]);

  const [bestRecords, setBestRecords] = useState<SnipRecord[]>(loadRecords);
  const [tournamentsWon, setTournamentsWon] = useState<number>(loadTrophies);

  const availableLadderNodeIds = openStops(defeatedLadderNodeIds, ngxActive);

  const activeLadderNode =
    TOURNAMENT_LADDER_NODES.find((n) => n.id === selectedLadderNodeId && availableLadderNodeIds.includes(n.id)) ||
    TOURNAMENT_LADDER_NODES.find((n) => availableLadderNodeIds.includes(n.id)) ||
    TOURNAMENT_LADDER_NODES[0];

  const activeLadderNodeRef = useRef<LadderNode>(activeLadderNode);
  activeLadderNodeRef.current = activeLadderNode;

  // Everything beaten and nowhere left to go: the next step is a new climb
  const climbComplete = availableLadderNodeIds.length === 0 && defeatedLadderNodeIds.length > 0;
  const pickedNode = TOURNAMENT_LADDER_NODES.find((n) => n.id === selectedLadderNodeId);
  const [flashNotice, setFlashNotice] = useState<string | null>(null);
  const mapNotice = climbComplete
    ? 'Climb complete — start a new climb from Who.'
    : pickedNode?.ngxOnly && !ngxActive
    ? `◆ NGX is off — ${pickedNode.shortStopLabel} is locked, so you are routed to ${activeLadderNode.shortStopLabel}. Turn NGX on at the Door for the golden stop.`
    : null;
  const startsFresh = newClimb || climbComplete;

  // Fetch the next screen's code while the player is reading this one
  useEffect(() => {
    const nextUp: Array<() => Promise<unknown>> =
      gameState === 'LANDING'
        ? [hasPlayed && !startsFresh ? loadTournamentLadder : loadCharacterSelectList]
        : gameState === 'CHARACTER_SELECT'
        ? [loadDietSelector]
        : gameState === 'SELECT_DIET'
        ? [loadTournamentLadder, loadSpecimenInspectModal]
        : gameState === 'TOURNAMENT_LADDER'
        ? [loadPoopLogCanvas, loadStrainControlPanel]
        : gameState === 'PLAYING'
        ? [loadJudgesScorecardModal, loadScoreRevealCardModal]
        : [];
    if (!nextUp.length) return;

    // Leave people on data saver or 2G alone
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
      .connection;
    if (connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))) return;

    const fetchAll = () => nextUp.forEach((load) => void loadWithRetry(load).catch(() => {}));
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(fetchAll, { timeout: 2000 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timerId = setTimeout(fetchAll, 300);
    return () => clearTimeout(timerId);
  }, [gameState, hasPlayed, startsFresh]);

  // Delayed beats inside a bout (snip, splash, flush prompt). Leaving the bout cancels
  // them, so an old bout can't write its result into a new one.
  const boutIdRef = useRef<number>(0);
  const boutTimersRef = useRef<number[]>([]);
  const cancelBoutTimers = useCallback(() => {
    boutIdRef.current += 1;
    boutTimersRef.current.forEach((id) => window.clearTimeout(id));
    boutTimersRef.current = [];
  }, []);
  const afterBeat = useCallback((run: () => void, delayMs: number) => {
    const boutId = boutIdRef.current;
    boutTimersRef.current.push(
      window.setTimeout(() => {
        if (boutIdRef.current === boutId) run();
      }, delayMs)
    );
  }, []);
  useEffect(() => cancelBoutTimers, [cancelBoutTimers]);

  // The stop a bout started on stays put until that bout is over
  const boutNodeRef = useRef<LadderNode | null>(null);
  const boutNgxRef = useRef<boolean>(false);
  const inBout =
    gameState === 'PLAYING' ||
    (dietReturn === 'match' && (gameState === 'SELECT_DIET' || gameState === 'CHARACTER_SELECT'));
  const boutNode = inBout && boutNodeRef.current ? boutNodeRef.current : activeLadderNode;

  const boutNgx = inBout && boutNodeRef.current ? boutNgxRef.current : ngxActive;
  const goldenStop = gameMode === 'TOURNAMENT' && Boolean(boutNode.goldenToilet);
  const goldenMult = goldenStop ? GOLDEN_BOWL_MULT : 1;

  const activeOpponent = ALL_COMPETITORS[boutNode.competitorId];

  const waterDepth = gameMode === 'PRECISION_SNIP' ? 52 : boutNode.waterDepthCm;
  const waterRemaining = waterDepth - lengthCm;
  const goldenScoreThreshold = getGoldenScoreThreshold(gameMode, bestRecords);

  // Sound toggle sync (including background mall/toilet ambience)
  useEffect(() => {
    sounds.setEnabled(soundEnabled);
    saveSoundEnabled(soundEnabled);
  }, [soundEnabled]);
  const handleToggleSound = useCallback(() => setSoundEnabled((prev) => !prev), []);

  // Nurse Brenda and the NGX meals leave with the switch and come back with it
  const loadoutRef = useRef({ skinId: playerSkinId, meal: mealSelection });
  loadoutRef.current = { skinId: playerSkinId, meal: mealSelection };
  const syncLoadoutToNgx = useCallback((active: boolean) => {
    const next = active ? restoreNgxPicks() : stashNgxPicks(loadoutRef.current);
    if (!next) return;
    setPlayerSkinId(next.skinId);
    setMealSelection(next.meal);
  }, []);
  useEffect(() => {
    if (!inBout) syncLoadoutToNgx(ngxActive);
  }, [ngxActive, inBout, syncLoadoutToNgx]);

  // Standing on a golden stop when NGX goes off: step back to the nearest open one
  useEffect(() => {
    if (ngxActive || inBout) return;
    const isGolden = (id: string | null) => TOURNAMENT_LADDER_NODES.some((n) => n.id === id && n.ngxOnly);
    if (!isGolden(selectedLadderNodeId)) return;
    setScoutedNodeId(activeLadderNodeRef.current.id);
    setSelectedLadderNodeId(activeLadderNodeRef.current.id);
    setFlashNotice('NGX OFF — golden stops locked');
  }, [ngxActive, inBout, selectedLadderNodeId]);
  useEffect(() => {
    if (!flashNotice) return;
    const timerId = window.setTimeout(() => setFlashNotice(null), 4000);
    return () => window.clearTimeout(timerId);
  }, [flashNotice]);

  const handleToggleNgx = useCallback(() => {
    if (inBout) return;
    if (
      ngxOn &&
      hasNgxPicks(loadoutRef.current) &&
      !window.confirm('NGX off — Nurse Brenda and NGX meal go back to defaults?')
    ) {
      return;
    }
    saveNgxOn(!ngxOn);
    setNgxOn(!ngxOn);
    sounds.playClick();
  }, [inBout, ngxOn]);

  // Unlock background ambience seamlessly on the first user interaction
  useEffect(() => {
    const handleUnlock = () => {
      if (soundEnabled) {
        sounds.unlockAndStartAmbience();
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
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

  useEffect(() => {
    if (countdown <= 0) return;
    const timerId = window.setTimeout(() => setCountdown((n) => Math.max(0, n - 1)), 650);
    return () => window.clearTimeout(timerId);
  }, [countdown]);

  // Brenda snaps her glove on the word go
  const lastCountdownRef = useRef<number>(0);
  useEffect(() => {
    const wasLastBeat = lastCountdownRef.current === 1 && countdown === 0;
    lastCountdownRef.current = countdown;
    if (wasLastBeat && gameState === 'PLAYING' && playerSkinId === 'midwife') sounds.playGloveSnap();
  }, [countdown, gameState, playerSkinId]);

  // Initialize 1v1 challenger opponent for the chosen ladder node
  const setupLadderOpponent = useCallback((node: LadderNode) => {
    const base = ALL_COMPETITORS[node.competitorId];
    setCompetitors([
      {
        ...base,
        currentLength: 0,
        currentWeight: 0,
        tension: 0,
        status: 'ready' as const,
        score: 0
      }
    ]);
  }, []);

  // Start a new match (World Map for Tournament Derby, direct Target Range for Precision Trial)
  const handleStartMatch = useCallback((mode: GameMode = 'TOURNAMENT', resetClimb: boolean = false) => {
    cancelBoutTimers();
    sounds.playPlonkTransition(0.68);
    setPendingJudgeBout(null);
    boutNodeRef.current = null;
    setDietReturn('conveyor');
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
  }, [cancelBoutTimers]);

  // Confirm RPG meal fighter and begin (or restart) the active play round
  const handleConfirmDiet = useCallback((overrideNode?: LadderNode | unknown) => {
    cancelBoutTimers();
    sounds.playClick();
    const requestedNode: LadderNode =
      overrideNode && typeof overrideNode === 'object' && 'competitorId' in overrideNode
        ? (overrideNode as LadderNode)
        : activeLadderNode;
    const targetNode = requestedNode.ngxOnly && !ngxActive ? activeLadderNode : requestedNode;

    syncLoadoutToNgx(ngxActive);
    boutNgxRef.current = ngxActive;
    boutNodeRef.current = targetNode;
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

    // Reset Smack Bum risk-reward state
    setSmackCount(0);
    setSmackBonusTotal(0);
    setLastSmackTimestamp(0);
    setLastSmackBonus(0);
    setLastShartTimestamp(0);
    isFartingRef.current = false;
    setDroppedEarly(false);

    // Reset Poop Quality & Emotiveness telemetry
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
    markPlayed();
    setHasPlayed(true);
    setNewClimb(false);
    setCountdown(3);
    setGameState('PLAYING');
  }, [
    activeLadderNode,
    selectedLadderNodeId,
    gameMode,
    setupLadderOpponent,
    ngxActive,
    syncLoadoutToNgx,
    cancelBoutTimers
  ]);

  const handleCycleInspectZoom = useCallback(() => {
    sounds.playClick();
    setInspectZoom((z) => (z < 1.2 ? 1.4 : z < 1.65 ? 1.85 : 1.0));
  }, []);

  const handleToggleRuler = useCallback(() => {
    sounds.playClick();
    setShowRuler((r) => !r);
  }, []);

  // Interactive Whirlpool Flush Action
  const handleTriggerFlush = useCallback(() => {
    if (isFlushing) return;
    triggerHaptic([60, 40, 100, 60, 180, 80, 240]);
    sounds.playFlush(true);
    setIsFlushing(true);
    setAwaitingFlush(false);
  }, [isFlushing]);

  const handleFlushComplete = useCallback(() => {
    setIsFlushing(false);
    setAwaitingFlush(false);

    if (gameModeRef.current === 'TOURNAMENT') {
      const rec = lastSnipRecordRef.current;
      const opp = competitorsRef.current[0];
      const node = boutNodeRef.current ?? activeLadderNodeRef.current;

      const resolvedRec: SnipRecord = rec ?? {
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
        resolvedRec,
        opp,
        node.waterDepthCm,
        node.tier,
        { guestCount: boutNgxRef.current ? rollGuestJudges() : 0, goldenBowl: Boolean(node.goldenToilet) }
      );
      setPendingJudgeBout({
        evaluation,
        node,
        record: resolvedRec,
        opponent: opp
      });
      return;
    }

    setGameState('ROUND_SUMMARY');
  }, []);

  // One way out of the judges' table: next stop, rematch, or change what you ate.
  // The result is banked first whichever you pick, and only ever once.
  const settledBoutKeyRef = useRef<string>('');
  const handleLeaveJudges = useCallback((exit: BoutExit) => {
    if (!pendingJudgeBout) return;
    const { evaluation, node, record } = pendingJudgeBout;
    const boutKey = `${record?.timestamp ?? 0}:${node.id}:${evaluation.totalScore}`;
    if (settledBoutKeyRef.current === boutKey) return;
    settledBoutKeyRef.current = boutKey;

    cancelBoutTimers();
    nextSlideRef.current = 'forward';
    setPendingJudgeBout(null);

    const settled = settleBout({
      won: evaluation.won,
      isBoss: Boolean(node.isBoss),
      nodeId: node.id,
      nextIds: node.nextIds,
      defeatedNodeIds: defeatedLadderNodeIds,
      firstNodeId: TOURNAMENT_LADDER_NODES[0].id,
      exit
    });
    setDefeatedLadderNodeIds(settled.defeatedNodeIds);
    if (settled.selectedNodeId) setSelectedLadderNodeId(settled.selectedNodeId);
    if (evaluation.won) setScoutedNodeId(null);

    if (settled.tournamentWin) {
      const titles = tournamentsWon + 1;
      setTournamentsWon(titles);
      saveTrophies(titles);
      setLastBoutBanner(null);
      markClimbWon();
      setHasPlayed(false);
      setNewClimb(true);
    } else {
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
    }

    if (settled.destination === 'REMATCH') {
      handleConfirmDiet(settled.tournamentWin ? TOURNAMENT_LADDER_NODES[0] : node);
      return;
    }
    if (exit === 'loadout') setDietReturn('scorecard-settled');
    setGameState(settled.destination);
  }, [pendingJudgeBout, defeatedLadderNodeIds, tournamentsWon, handleConfirmDiet, cancelBoutTimers]);

  // A win is the player's the moment the judges rule. Store it now, so closing the tab
  // on the scorecard can't cost them the stop. Leaving the table writes the same values.
  useEffect(() => {
    if (!pendingJudgeBout?.evaluation.won) return;
    const { node } = pendingJudgeBout;
    const settled = settleBout({
      won: true,
      isBoss: Boolean(node.isBoss),
      nodeId: node.id,
      nextIds: node.nextIds,
      defeatedNodeIds: defeatedLadderNodeIds,
      firstNodeId: TOURNAMENT_LADDER_NODES[0].id,
      exit: 'next'
    });
    saveDefeatedNodes(settled.defeatedNodeIds);
    if (settled.selectedNodeId) saveSelectedNode(settled.selectedNodeId);
    if (settled.tournamentWin) {
      saveTrophies(tournamentsWon + 1);
      markClimbWon();
    }
  }, [pendingJudgeBout, defeatedLadderNodeIds, tournamentsWon]);

  // Every judged bout goes to the player's Portrait once, win or lose
  const [portraitSync, setPortraitSync] = useState<PortraitSync | null>(null);
  const syncedRecordRef = useRef<SnipRecord | null>(null);
  useEffect(() => {
    if (!pendingJudgeBout?.record || NGX_PREVIEW_BUILD) return;
    const { evaluation, node, record } = pendingJudgeBout;
    if (syncedRecordRef.current === record) return;
    syncedRecordRef.current = record;
    setPortraitSync('saving');
    void saveBoutToPortrait({ evaluation, node, record, fighter: activePlayerSkin, meal: selectedDiet }).then(
      (result) => {
        if (syncedRecordRef.current === record) setPortraitSync(result);
      }
    );
  }, [pendingJudgeBout, activePlayerSkin, selectedDiet]);

  // The Push / Strain action
  const handlePushStart = useCallback(() => {
    if (gameState !== 'PLAYING' || isSnapped || isSnipping || countdown > 0) return;
    setIsPushing(true);
    lastStrainPulseAtRef.current = Date.now();
    sounds.playStrain(0.6, 1.0, playerSkinId);
  }, [gameState, isSnapped, isSnipping, playerSkinId, countdown]);

  const handlePushEnd = useCallback(() => {
    setIsPushing(false);
  }, []);

  useEffect(() => {
    isFartingRef.current = isFarting;
  }, [isFarting]);

  // Fart Boost action (with random Shart chance on release)
  const handleFartStart = useCallback(() => {
    if (gameState !== 'PLAYING' || isSnapped || isSnipping || lengthCm < 0.5) return;
    isFartingRef.current = true;
    setIsFarting(true);
  }, [gameState, isSnapped, isSnipping, lengthCm]);

  const handleFartEnd = useCallback(() => {
    if (!isFartingRef.current) return;
    isFartingRef.current = false;
    setIsFarting(false);

    if (gameState === 'PLAYING' && !isSnapped && !isSnipping && lengthCm >= 0.5) {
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

      const chosenSide: 'left' | 'right' = side || (Math.random() < 0.5 ? 'left' : 'right');
      const riskPct = Math.max(
        6,
        Math.min(88, Math.round(10 + tension * 0.3 + smackCount * 10 + effectiveStats.slapRiskMod))
      );
      const rewardPts = Math.round(
        (190 + lengthCm * 16 + smackCount * 160) * effectiveStats.slapBonusMult
      );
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

        afterBeat(() => {
          const currentTierMeta = QUALITY_TIERS[qualityTier];
          const qualityMultiplier = passedPrecision ? currentTierMeta.multiplier : 1.0;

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
                Math.round((lengthCm * 14 + weightGrams * 0.5) * 0.8 * effectiveStats.scoreMult * goldenMult)
              );

          const goldenAscended = totalPoints >= goldenScoreThreshold;
          const newlyUnlocked: string[] = [];
          if (passedPrecision) newlyUnlocked.push('cheeky_gambler');
          if (goldenAscended) newlyUnlocked.push('golden_idol');
          if (newlyUnlocked.length > 0) saveAchievements(newlyUnlocked);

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
            smackBonus: passedPrecision ? smackBonusTotal + Math.round(150 * effectiveStats.slapBonusMult) : 0,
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

          afterBeat(() => {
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
      goldenMult,
      saveAchievements,
      afterBeat
    ]
  );

  // The Decisive Regular Snip Action
  const handleSnip = useCallback(() => {
    if (gameState !== 'PLAYING' || lengthCm < 2 || isSnapped || isSnipping) return;

    setIsPushing(false);
    setIsSnipping(true);
    sounds.playSnip();

    afterBeat(() => {
      setCleanCut(true);
      setExpression('triumphant');

      const isPrecision = gameMode === 'PRECISION_SNIP';
      const errCm = Math.abs(lengthCm - precisionTargetCm);
      const passedPrecision = isPrecision && errCm <= 3.5;

      const lengthBonus = isPrecision ? lengthCm * 10 : lengthCm * 20;
      const weightBonus = isPrecision ? weightGrams * 0.35 : weightGrams * 1.1;
      const cleanBonus = 150;
      const precisionBonus = isPrecision ? getPrecisionAccuracyBonus(errCm) : 0;

      const rawBase = lengthBonus + weightBonus + cleanBonus + precisionBonus + smackBonusTotal;
      const currentTierMeta = QUALITY_TIERS[qualityTier];
      const qualityMultiplier = currentTierMeta.multiplier;
      const qualityBonus = Math.round(rawBase * (qualityMultiplier - 1));
      const totalPoints = Math.round(rawBase * qualityMultiplier * effectiveStats.scoreMult * goldenMult);
      const goldenAscended = totalPoints >= goldenScoreThreshold;

      const newlyUnlocked: string[] = [];
      if (qualityScore >= 55) newlyUnlocked.push('artisanal_touch');
      if (qualityScore >= 75) newlyUnlocked.push('sentient_soul');
      if (goldenAscended) newlyUnlocked.push('golden_idol');
      if (fartVentAccumRef.current >= 2.0) newlyUnlocked.push('fart_alchemist');
      if (emotionsHistory.length >= 4) newlyUnlocked.push('drama_queen');
      if (smackCount >= 1 && lengthCm >= 20) newlyUnlocked.push('cheeky_gambler');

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
        cleanBonus,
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

      afterBeat(() => {
        setAwaitingFlush(true);
      }, 750);
    }, 350);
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
    afterBeat
  ]);

  // Handle premature snap
  const triggerPrematureSnap = useCallback(() => {
    setIsPushing(false);
    setIsSnapped(true);
    setExpression('snapped');
    sounds.playSnapBreak();

    afterBeat(() => {
      sounds.playPlop(0.5, playerSkinId);
      const snappedLen = Number((lengthCm * 0.35).toFixed(1));
      const penaltyScore = Math.max(0, Math.round(lengthCm * 4 * goldenMult));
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
        qualityMultiplier: 1.0,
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
        precisionErrorCm: isPrecision ? Number(Math.abs(snappedLen - precisionTargetCm).toFixed(2)) : undefined,
        precisionPassed: isPrecision ? false : undefined
      };
      setLastSnipRecord(record);
      lastSnipRecordRef.current = record;
      saveRecord(record);

      afterBeat(() => {
        setAwaitingFlush(true);
      }, 800);
    }, 400);
  }, [gameMode, precisionTargetCm, lengthCm, weightGrams, qualityScore, emotionsHistory, selectedDiet, smackCount, playerSkinId, afterBeat, goldenMult]);

  // Save record to local storage
  const saveRecord = (rec: SnipRecord) => {
    setBestRecords((prev) => {
      const updated = [rec, ...prev].slice(0, 20);
      saveRecords(updated);
      return updated;
    });
  };

  // Keyboard shortcut listeners (Scoped cleanly to active gameplay + global Mute/Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyM') {
        handleToggleSound();
        return;
      }
      if (e.code === 'Escape') {
        // Close the top one only
        if (showInspectModal) setShowInspectModal(false);
        else if (showHallOfFame) setShowHallOfFame(false);
        else if (showHelp) setShowHelp(false);
        return;
      }

      // Only intercept gameplay controls while actively playing with no modal or judge sequence open
      if (gameState !== 'PLAYING' || showHelp || showHallOfFame || showInspectModal || pendingJudgeBout) return;

      // Space or Enter on a focused button presses that button, not the gameplay control
      if (e.code === 'Space' || e.code === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target && (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable)) return;
      }

      if (awaitingFlush) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF') {
          e.preventDefault();
          handleTriggerFlush();
          return;
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        spaceHeldRef.current = true;
        if (!isPushing) handlePushStart();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        fartKeyHeldRef.current = true;
        if (!isFarting) handleFartStart();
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
      if (document.hidden) releaseActiveHolds();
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
      // 1. Player Physics Update
      if (isFarting) {
        // High-velocity gaseous thrust downward + pressure relief!
        setLengthCm((prev) => {
          const speed = 4.8 * effectiveStats.pushSpeedMult;
          const next = prev + speed * 0.05;
          setWeightGrams(next * 12.5 * effectiveStats.bonusWeightMult);

          if (next >= waterDepth) {
            triggerPrematureSnap();
            return waterDepth;
          }
          return next;
        });

        // Fart vents gas and relieves sphincter tension scaled by Drink/Meal + Character fartVentMult
        const fartRelief = 2.2 * effectiveStats.fartVentMult;
        setTension((prev) => Math.max(0, prev - fartRelief));
      } else if (isPushing) {
        setLengthCm((prev) => {
          const speed = 2.6 * effectiveStats.pushSpeedMult;
          const next = prev + speed * 0.05;

          // Estimate weight based on density & volume (cross section * length)
          setWeightGrams(next * 12.5 * effectiveStats.bonusWeightMult);

          // Check for water touch limit
          if (next >= waterDepth) {
            triggerPrematureSnap();
            return waterDepth;
          }

          return next;
        });

        // Tension increases while pushing, accelerating as log gets longer
        setTension((prev) => {
          const baseRate = 1.35 * effectiveStats.tensionRiseMult;
          const lengthWeightFactor = 1 + (lengthCm / 20) * (1 / effectiveStats.tensileStrengthMult);
          const next = prev + baseRate * lengthWeightFactor;

          if (next >= 100) {
            triggerPrematureSnap();
            return 100;
          }

          if (next > 80 && Math.random() < 0.2) {
            sounds.playTensionWarning();
          }

          return next;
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
      } else {
        // When not pushing, sphincter tension gradually relaxes scaled by meal + character cooldownMult!
        setTension((prev) => Math.max(0, prev - 1.8 * effectiveStats.cooldownMult));
      }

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
        // The last quarter is hard yards: gains shrink as quality nears 100
        const topEndDrag = prevQ > 75 ? Math.max(0.2, (100 - prevQ) / 25) : 1;
        const scaledDelta = delta > 0 ? delta * effectiveStats.qualityGainMult * topEndDrag : delta;
        return Math.min(100, Math.max(15, Number((prevQ + scaledDelta).toFixed(2))));
      });

      // Update emotive expression and record unique emotional experience
      let nextExpr: PoopExpression = 'curious';
      if (tension > 85) {
        nextExpr = 'panicked';
      } else if (tension > 55 || isPushing) {
        nextExpr = 'sweating';
      } else if (lengthCm > 25) {
        nextExpr = 'determined';
      } else if (lengthCm > 10) {
        nextExpr = 'happy';
      } else {
        nextExpr = 'curious';
      }
      setExpression(nextExpr);
      setEmotionsHistory((prevEmotions) => {
        if (!prevEmotions.includes(nextExpr)) {
          setQualityScore((q) => Math.min(100, q + 3.5));
          return [...prevEmotions, nextExpr];
        }
        return prevEmotions;
      });

      // 2. Competitor AI Simulation (Tournament Mode only)
      if (gameMode === 'TOURNAMENT') {
        setCompetitors((prevCompetitors) => {
          return prevCompetitors.map((comp) => {
            if (comp.status === 'snipped' || comp.status === 'snapped') {
              return comp;
            }

            const oppProfile = composeMealProfile(comp.mealSelection);
            const isBotPushing = Math.random() < 0.85;
            let newLength = comp.currentLength;
            let newTension = comp.tension;
            let newStatus = comp.status;

            if (isBotPushing) {
              newStatus = 'pushing';
              newLength += comp.pushSpeed * 0.05 * (0.8 + Math.random() * 0.4);
              newTension += 1.4 * oppProfile.tensionRiseMult * (1 + newLength / 35);
            } else {
              newTension = Math.max(0, newTension - 2.0);
            }

            const newWeight = newLength * 12.0 * oppProfile.bonusWeightMult;

            if (newLength >= comp.tensileLimit || newTension >= 100) {
              return {
                ...comp,
                status: 'snapped',
                currentLength: Number((newLength * 0.35).toFixed(1)),
                currentWeight: Number((newWeight * 0.35).toFixed(1)),
                dialogue: "Darn it! Lost my continuous piece!",
                score: Math.round(newLength * 5)
              };
            }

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
          });
        });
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

  // Browser Back & Mobile Back Gesture Support.
  // Back closes whatever is on top first, then steps back along the conveyor.
  const backContext = {
    gameState,
    showHelp,
    showHallOfFame,
    showInspectModal,
    pendingJudgeBout,
    dietReturn,
    whoReturn,
    handleLeaveJudges
  };
  const backContextRef = useRef(backContext);
  backContextRef.current = backContext;

  useEffect(() => {
    const pushStep = (state: GameState) => {
      try {
        window.history.pushState({ gameState: state }, '');
      } catch {
        // ignore if restricted
      }
    };
    const slideTo = (direction: 'forward' | 'back', next: GameState) => {
      nextSlideRef.current = direction;
      setSlideDirection(direction);
      setGameState(next);
    };

    try {
      window.history.replaceState({ gameState: 'LANDING' }, '');
    } catch {
      // ignore if restricted
    }

    const handlePopState = (e: PopStateEvent) => {
      const now = backContextRef.current;

      if (now.showInspectModal) {
        setShowInspectModal(false);
        pushStep(now.gameState);
      } else if (now.showHallOfFame) {
        setShowHallOfFame(false);
        pushStep(now.gameState);
      } else if (now.showHelp) {
        setShowHelp(false);
        pushStep(now.gameState);
      } else if (now.pendingJudgeBout) {
        now.handleLeaveJudges('next');
      } else if (
        now.dietReturn === 'match' &&
        (now.gameState === 'SELECT_DIET' || now.gameState === 'CHARACTER_SELECT')
      ) {
        // Mid-bout menu: go back to the bout, not out of it
        const toMenu = now.gameState === 'CHARACTER_SELECT' && now.whoReturn === 'SELECT_DIET';
        slideTo(toMenu ? 'back' : 'forward', toMenu ? 'SELECT_DIET' : 'PLAYING');
        pushStep('TOURNAMENT_LADDER');
      } else if (now.gameState === 'ROUND_SUMMARY' || now.gameState === 'TOURNAMENT_WIN') {
        const target: GameState = now.gameState === 'ROUND_SUMMARY' ? 'SELECT_DIET' : 'CHARACTER_SELECT';
        slideTo('back', target);
        pushStep(target);
      } else {
        if (now.gameState === 'PLAYING') {
          cancelBoutTimers();
          setIsPushing(false);
          setIsFarting(false);
          boutNodeRef.current = null;
          if (now.dietReturn === 'match') setDietReturn('conveyor');
        }
        slideTo('back', safeHistoryTarget(e.state?.gameState));
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [cancelBoutTimers]);

  useEffect(() => {
    if (!belongsInHistory(gameState, dietReturn)) return;
    try {
      if (window.history.state?.gameState !== gameState) {
        window.history.pushState({ gameState }, '');
      }
    } catch {
      // ignore if restricted
    }
  }, [gameState, dietReturn]);

  const handleRetryStage = () => {
    sounds.playFlush();
    if (gameMode === 'PRECISION_SNIP') {
      setPrecisionTargetCm(generatePrecisionTarget());
    }
    handleConfirmDiet(activeLadderNode);
  };

  const handleMainMenu = () => {
    cancelBoutTimers();
    sounds.playPlonkTransition(0.68);
    setPendingJudgeBout(null);
    boutNodeRef.current = null;
    setDietReturn('conveyor');
    setWhoReturn(null);
    setIsPushing(false);
    setIsFarting(false);
    setGameState('CHARACTER_SELECT');
  };

  const bestScoreRecord = bestRecords.length > 0 ? Math.max(...bestRecords.map((r) => r.totalPoints)) : 0;
  const bestLengthRecord = bestRecords.length > 0 ? Math.max(...bestRecords.map((r) => r.lengthCm)) : 0;
  const hasGoldAward = bestRecords.some((r) => Boolean(r.goldenAscended));
  const livePrecisionErr = Math.abs(lengthCm - precisionTargetCm);
  const liveProjectedScore =
    gameMode === 'PRECISION_SNIP'
      ? Math.round(
          (getPrecisionAccuracyBonus(livePrecisionErr) + lengthCm * 10 + 150 + smackBonusTotal) *
            QUALITY_TIERS[qualityTier].multiplier *
            effectiveStats.scoreMult
        )
      : Math.round(
          (lengthCm * 20 + weightGrams * 1.1 + 150 + smackBonusTotal) *
            QUALITY_TIERS[qualityTier].multiplier *
            effectiveStats.scoreMult
        );
  const isGoldenAscendedLive =
    !isSnapped &&
    !(droppedEarly && gameMode !== 'PRECISION_SNIP') &&
    liveProjectedScore >= goldenScoreThreshold;

  const isInspecting = gameState === 'PLAYING' && awaitingFlush && !isFlushing;
  const inspectedRecord = lastSnipRecord;
  const inspectedLengthCm = inspectedRecord ? inspectedRecord.lengthCm : lengthCm;
  const inspectedScore = inspectedRecord
    ? inspectedRecord.totalPoints
    : isSnapped
    ? Math.max(0, Math.round(lengthCm * 4 * goldenMult))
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
      judgeSubtext = `vs ${opp?.name || 'Rival'} · ${boutNgx ? '3 judges + alien guests' : '3 Olympic judges'} score after flush`;
    }
  } else {
    const errCm = inspectedRecord?.precisionErrorCm ?? Math.abs(inspectedLengthCm - precisionTargetCm);
    const passed = Boolean(inspectedRecord?.precisionPassed) && !inspectedRecord?.snapped;
    judgeWon = passed;
    if (inspectedRecord?.snapped) {
      judgeGrade = 'F';
      judgeHeadline = 'Specimen Snapped';
      judgeSubtext = `Target was ${precisionTargetCm.toFixed(1)} cm`;
    } else {
      judgeGrade = inspectedRecord?.goldenAscended || errCm <= 0.3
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

  const activeBottomTab: BottomNavTab | null =
    gameState === 'CHARACTER_SELECT'
      ? 'roster'
      : gameState === 'SELECT_DIET'
      ? 'menu'
      : gameState === 'TOURNAMENT_LADDER'
      ? 'map'
      : gameState === 'PLAYING'
      ? 'shit'
      : null;

  const isLanding = gameState === 'LANDING';
  const showAppNav =
    !isLanding && gameState !== 'PLAYING' && gameState !== 'TOURNAMENT_WIN' && gameState !== 'ROUND_SUMMARY';

  // Pop-ups download on first use, then stay mounted
  const openedRef = useRef({ help: false, records: false, inspect: false, judges: false });
  if (showHelp) openedRef.current.help = true;
  if (showHallOfFame) openedRef.current.records = true;
  if (showInspectModal) openedRef.current.inspect = true;
  if (pendingJudgeBout) openedRef.current.judges = true;

  // Work out which way the new screen slides in
  if (gameState !== lastGameState) {
    setLastGameState(gameState);
    setSlideDirection(nextSlideRef.current ?? (stepOrder(gameState) < stepOrder(lastGameState) ? 'back' : 'forward'));
    nextSlideRef.current = null;
  }

  const goHome = () => {
    cancelBoutTimers();
    sounds.playPlonkTransition(0.68);
    setShowInspectModal(false);
    setShowHallOfFame(false);
    setGameState('LANDING');
  };

  const restartClimb = () => {
    setDefeatedLadderNodeIds([]);
    setSelectedLadderNodeId(TOURNAMENT_LADDER_NODES[0].id);
    setScoutedNodeId(null);
  };

  return (
    <div
      className={`relative min-h-screen flex flex-col bg-[#f3e9d2] text-[#2b211c] ${showAppNav ? 'pb-20' : ''}`}
    >
      {/* STEP 01: THE DOOR */}
      {isLanding && (
        <LaunchSplashScreen
          continueLabel={
            startsFresh
              ? 'PLAY — New climb: Who first'
              : hasPlayed
              ? `CONTINUE — ${activePlayerSkin.name} vs ${ALL_COMPETITORS[activeLadderNode.competitorId].name} · ${activeLadderNode.shortStopLabel}`
              : undefined
          }
          onEnter={() => {
            setDietReturn('conveyor');
            setWhoReturn(null);
            setGameState(hasPlayed && !startsFresh ? 'TOURNAMENT_LADDER' : 'CHARACTER_SELECT');
          }}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onOpenHelp={() => setShowHelp(true)}
          returning={hasPlayed && !startsFresh}
          currentFighterName={activePlayerSkin.name}
          currentFighterCardSrc={ROSTER_CARD_ART[activePlayerSkin.id]}
          climbProgress={
            defeatedLadderNodeIds.length / TOURNAMENT_LADDER_NODES.filter((n) => ngxActive || !n.ngxOnly).length
          }
          ngxOwned={ngxOwned}
          ngxOn={ngxOn}
          onToggleNgx={handleToggleNgx}
        />
      )}

      <MallRestroomBackdrop dimmed={!isLanding && gameState !== 'CHARACTER_SELECT'} golden={gameState === 'PLAYING' && goldenStop} />

      {/* Top Bar */}
      {!isLanding && gameState !== 'PLAYING' && gameState !== 'TOURNAMENT_WIN' && (
        <TopNavBar
          ngxOwned={ngxOwned}
          ngxOn={ngxOn}
          onToggleNgx={handleToggleNgx}
          ngxLocked={inBout}
          gameState={gameState}
          onGoHome={goHome}
          onOpenHelp={() => setShowHelp(true)}
          onOpenRecords={() => setShowHallOfFame(true)}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
        />
      )}

      {/* Main Content Area */}
      <main
        key={gameState}
        className={`${
          slideDirection === 'back' ? 'conveyor-slide-back' : 'conveyor-slide'
        } relative z-10 flex-1 max-w-6xl lg:max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col justify-center`}
      >
        {/* STEP 02: WHO */}
        {gameState === 'CHARACTER_SELECT' && (
          <div className="w-full py-1 sm:py-2 animate-panel-pop">
            {startsFresh && (
              <div className="mb-2 rounded-xl border-2 border-[#a88227] bg-gradient-to-b from-[#fff3c4] to-[#f2d672] px-3.5 py-2 text-center font-display font-black text-[#5c4206]">
                New climb — Who → Eat → Where → Shit
              </div>
            )}
            <LazyScreen fallback={<ScreenLoading />}>
              <CharacterSelectList
                ngxOwned={ngxOwned}
                ngxActive={ngxActive}
                playerSkinId={playerSkinId}
                onSelectPlayerSkin={handleSelectPlayerSkin}
                mealProfile={selectedDiet}
                confirmLabel="LOCK IN & OPEN EAT MENU"
                backLabel={STEP_LABELS[whoReturn ?? whoBackTarget(dietReturn)] ?? 'Door'}
                onBack={() => {
                  sounds.playPlonkTransition(0.68);
                  const target = whoReturn ?? whoBackTarget(dietReturn);
                  setWhoReturn(null);
                  goBackTo(target);
                }}
                onConfirm={() => {
                  setWhoReturn(null);
                  if (climbComplete) restartClimb();
                  setGameState('SELECT_DIET');
                }}
              />
            </LazyScreen>
          </div>
        )}

        {/* STEP 04: WHERE */}
        {gameState === 'TOURNAMENT_LADDER' && (
          <LazyScreen fallback={<ScreenLoading />}>
            <TournamentLadder
              ngxOwned={ngxOwned}
              ngxActive={ngxActive}
              mealProfile={selectedDiet}
              playerSkinId={playerSkinId}
              defeatedNodeIds={defeatedLadderNodeIds}
              selectedNodeId={activeLadderNode.id}
              lastBoutBanner={lastBoutBanner}
              bestLengthCm={bestLengthRecord}
              bestScorePts={bestScoreRecord}
              hasGoldAward={hasGoldAward}
              tournamentsWon={tournamentsWon}
              scoutedNodeId={scoutedNodeId}
              onScoutNode={setScoutedNodeId}
              notice={flashNotice ?? mapNotice}
              onChangeWho={() => {
                sounds.playPlonkTransition(0.68);
                setDietReturn('ladder');
                setWhoReturn('TOURNAMENT_LADDER');
                goBackTo('CHARACTER_SELECT');
              }}
              onSelectNode={(nodeId) => setSelectedLadderNodeId(nodeId)}
              onFightChallenger={(node) => {
                setSelectedLadderNodeId(node.id);
                handleConfirmDiet(node);
              }}
              onCustomizeFighter={() => {
                sounds.playPlonkTransition(0.68);
                setDietReturn('ladder');
                goBackTo('SELECT_DIET');
              }}
              onResetLadder={() => {
                sounds.playClick();
                restartClimb();
                setLastBoutBanner(null);
              }}
              onBack={() => {
                sounds.playPlonkTransition(0.68);
                setDietReturn('conveyor');
                goBackTo('SELECT_DIET');
              }}
            />
          </LazyScreen>
        )}

        {/* STEP 03: EAT, WITH THE LIVE POO PREVIEW */}
        {gameState === 'SELECT_DIET' && (
          <LazyScreen fallback={<ScreenLoading />}>
            <DietSelector
              ngxActive={ngxActive}
              gameMode={gameMode}
              onChangeMode={(mode) => {
                setGameMode(mode);
                if (mode === 'PRECISION_SNIP') {
                  setPrecisionTargetCm(generatePrecisionTarget());
                }
              }}
              playerSkinId={playerSkinId}
              onSelectPlayerSkin={handleSelectPlayerSkin}
              mealSelection={mealSelection}
              mealProfile={selectedDiet}
              effectiveStats={effectiveStats}
              onUpdateSelection={handleUpdateMealSelection}
              isMidRound={dietReturn === 'match'}
              backLabel={STEP_LABELS[eatBackTarget(dietReturn)] ?? 'Who'}
              focusedCourse={focusedCourse}
              onFocusedCourseChange={setFocusedCourse}
              onChangeFighter={() => {
                sounds.playClick();
                setWhoReturn('SELECT_DIET');
                goBackTo('CHARACTER_SELECT');
              }}
              onOpenInspect={() => {
                sounds.playClick();
                setShowInspectModal(true);
              }}
              onConfirm={() => {
                sounds.playClick();
                if (dietReturn !== 'match') setGameMode('TOURNAMENT');
                setGameState(dietReturn === 'match' ? 'PLAYING' : 'TOURNAMENT_LADDER');
              }}
              onBack={() => {
                sounds.playClick();
                goBackTo(eatBackTarget(dietReturn));
              }}
              stageTitle={gameMode === 'TOURNAMENT' ? boutNode.toiletStopName : undefined}
              nextOpponent={gameMode === 'TOURNAMENT' ? activeOpponent : undefined}
            />
          </LazyScreen>
        )}

        {/* ACTIVE PLAYING VIEW (Mobile-First, Zero Clutter, Stage-Forward) */}
        {gameState === 'PLAYING' && (
          <div className="card-frame space-y-2 max-w-6xl mx-auto w-full p-2.5 sm:p-4">
            {/* Compact Single-Row Action Bar */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 bg-[#fffaf0] rounded-[10px] border-2 border-[#c9973f] shadow-[inset_0_0_0_2px_#c0392b,0_4px_0_rgba(74,46,32,0.22)]">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={
                    gameMode === 'TOURNAMENT'
                      ? () => {
                          cancelBoutTimers();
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
                  <span className="truncate max-w-[74px] sm:max-w-[140px]">
                    {activePlayerSkin.name}
                  </span>
                </button>

                <div className="min-w-0 text-xs font-mono text-[#5c4a40] truncate pl-0.5">
                  {gameMode === 'TOURNAMENT' ? (
                    <>
                      <strong className="text-[#a84234]">R{boutNode.tier + 1}/4</strong>
                      <span className="mx-1">·</span>
                      <span className="text-[#2b211c] font-semibold">vs {activeOpponent.name}</span>
                    </>
                  ) : (
                    <strong className="text-[#a84234]">Target {precisionTargetCm.toFixed(1)} cm</strong>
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
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#7c695d]" />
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

            {/* Mobile-Only 1-Line Live Context Strip */}
            <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-1.5 bg-[#fffaf0] rounded-[10px] border-2 border-[#c9973f] text-xs font-mono tabular-nums shadow-[0_4px_0_rgba(74,46,32,0.22)]">
              {gameMode === 'TOURNAMENT' && competitors[0] ? (
                <>
                  <span className="truncate font-sans font-bold text-[#2b211c] inline-flex items-center gap-1.5">
                    <RivalAvatar competitorId={competitors[0].id} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{competitors[0].name}</span>
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {competitors[0].currentLength.toFixed(1)} cm ·{' '}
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
                        ? Math.max(0, Math.round(lengthCm * 4 * goldenMult)).toLocaleString()
                        : liveProjectedScore.toLocaleString()}{' '}
                      pts
                    </span>
                    {isGoldenAscendedLive && <CrownGoldIcon className="w-3.5 h-3.5" />}
                  </span>
                </>
              )}
            </div>

            {/* Arena Grid: Main Canvas + Thumb Controls (8 Cols) + Desktop Context Sidebar (4 Cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              {/* Dominant Stage + Thumb Controls */}
              <div className="lg:col-span-8 space-y-2">
                <div className="relative h-[305px] sm:h-[450px] w-full">
                  <LazyScreen fallback={<StageLoading />}>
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
                      goldenToilet={goldenStop}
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
                  </LazyScreen>

                  {/* High-Tension Crimson Vignette Juice */}
                  {tension > 65 && !isSnipping && !isSnapped && !isFlushing && (
                    <div
                      className="absolute inset-0 pointer-events-none rounded-2xl transition-opacity duration-150"
                      style={{
                        boxShadow: `inset 0 0 46px rgba(225, 29, 72, ${Math.min(0.65, (tension - 65) / 48)})`
                      }}
                    />
                  )}

                  {/* 3-2-1 */}
                  {countdown > 0 && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                      <div
                        key={countdown}
                        className="text-7xl sm:text-8xl font-display font-black text-[#fffaf0] drop-shadow-[0_4px_0_#2b211c] animate-panel-pop"
                      >
                        {countdown}
                      </div>
                    </div>
                  )}

                  {goldenStop && (
                    <div className="golden-banner absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg border-2 border-[#a88227] text-[10px] font-mono font-black tracking-wide text-[#5c4206] pointer-events-none">
                      ◆ GOLDEN BOWL +10%
                    </div>
                  )}

                  {/* Subtle Inspection Hint (top-right inside stage) */}
                  {isInspecting && (
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#faf3e6]/92 border border-[#5a463a] text-[10px] font-mono font-semibold text-[#2b211c] pointer-events-none shadow-[0_4px_0_rgba(74,46,32,0.22)]">
                      Drag to pan · Tap log to poke
                    </div>
                  )}

                  {/* Water Danger Alert */}
                  {waterRemaining <= 8 && !isSnapped && !isSnipping && (
                    <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl bg-[#f3a69b] border-2 border-[#5c231c] text-[#2b120e] font-mono font-bold text-[11px] shadow-md flex items-center gap-1 z-20 whitespace-nowrap">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>WATER DANGER · SNIP!</span>
                    </div>
                  )}

                  {/* Brief Snip / Slap-Drop Flash (vanishes into clean Specimen Inspection View) */}
                  {(cleanCut || droppedEarly) && !awaitingFlush && !isFlushing && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                      <div
                        className={`px-4 py-2.5 bg-[#faf3e6]/95 rounded-2xl shadow-[0_4px_0_rgba(74,46,32,0.22),0_12px_24px_rgba(74,46,32,0.22)] border-2 text-center animate-panel-pop ${
                          droppedEarly && !(gameMode === 'PRECISION_SNIP' && livePrecisionErr <= 3.5)
                            ? 'border-[#b4362a]'
                            : 'border-[#2c6b3f]'
                        }`}
                      >
                        <div
                          className={`text-base sm:text-lg font-display font-black uppercase ${
                            droppedEarly && !(gameMode === 'PRECISION_SNIP' && livePrecisionErr <= 3.5)
                              ? 'text-[#b4362a]'
                              : 'text-[#2c6b3f]'
                          }`}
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

                {/* Docked Tactile Controls + Pre-Flush Inspection Deck */}
                <LazyScreen fallback={<PanelLoading />}>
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
                </LazyScreen>
              </div>

              {/* Desktop Right Sidebar (4 Cols — hidden on mobile so gameplay fits above fold) */}
              <div className="hidden lg:flex lg:col-span-4 flex-col space-y-2.5">
                {/* Score & Top 10% 24K Gold Goal */}
                <div
                  className={`p-3.5 rounded-2xl border-2 space-y-2 transition-colors shadow-sm ${
                    isGoldenAscendedLive
                      ? 'bg-[#fcf4ce] border-[#6a5624]'
                      : 'plaque-panel'
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#5c4a40]">
                      {isInspecting ? 'Measured Score' : 'Projected Score'}
                    </span>
                    <span className="text-xs font-mono text-[#a84234] font-bold tabular-nums">
                      {QUALITY_TIERS[qualityTier].multiplier}x Qual
                      {effectiveStats.scoreMult !== 1 ? ` · ${effectiveStats.scoreMult.toFixed(2)}x Mult` : ''}
                    </span>
                  </div>
                  <div className="text-2xl font-black font-mono text-[#2b211c] tabular-nums">
                    {inspectedScore.toLocaleString()}{' '}
                    <span className="text-xs font-bold text-[#a84234]">pts</span>
                  </div>
                  <div className="pt-2 border-t border-[#d4c3aa] flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        isGoldenAscendedLive ? 'font-bold text-[#8a5d10]' : 'text-[#5c4a40]'
                      }`}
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
                    <span className="font-bold text-[#2b211c]">{goldenScoreThreshold.toLocaleString()} pts</span>
                  </div>
                </div>

                {/* Mode-Specific Live Tracker */}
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
                        <span className="text-[10px] font-sans font-semibold text-[#5c4a40] block">Target</span>
                        <span className="text-base font-black text-[#2b211c]">
                          {precisionTargetCm.toFixed(1)} cm
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans font-semibold text-[#5c4a40] block">Delta</span>
                        <span
                          className={`text-base font-black ${
                            livePrecisionErr <= 0.8
                              ? 'text-[#2c6b3f]'
                              : lengthCm > precisionTargetCm
                              ? 'text-[#b4362a]'
                              : 'text-[#1d5c7a]'
                          }`}
                        >
                          {lengthCm >= precisionTargetCm ? '+' : '-'}
                          {livePrecisionErr.toFixed(1)} cm
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Concise Active Skin & 3-Part Meal Summary */}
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
                      <span className="truncate">{activePlayerSkin.name} · {selectedDiet.name}</span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[#a84234] shrink-0">Menu</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#5c4a40]">{selectedDiet.perkSummary}</div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TOURNAMENT WINNER VIEW */}
        {gameState === 'TOURNAMENT_WIN' && (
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
              <div className="text-xs font-mono font-bold text-[#a84234]">
                Sanctioned Circuit Complete
              </div>
              <h2 className="name-treatment text-4xl">
                Championship Secured
              </h2>
              <p className="text-xs text-[#5c4a40]">
                Cleared every sanctioned venue and outlasted Sir FlusheLot in the final bout.
              </p>
            </div>

            <div className="py-3 border-y border-[#cbb89e] font-mono tabular-nums bg-[#f6e59d]/50 rounded-xl">
              <div className="text-xs font-semibold text-[#5c4a40]">Championships Held</div>
              <div className="text-4xl font-black font-mono tabular-nums text-[#c9973f]">{tournamentsWon}</div>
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
          </div>
        )}
      </main>

      {/* PRECISION SNIPPER RESULT (Tournament goes to the judges instead) */}
      {gameState === 'ROUND_SUMMARY' && (
        <LazyScreen fallback={<ModalLoading />} resetKey={gameState}>
          <ScoreRevealCardModal
            playerRecord={lastSnipRecord}
            onRetry={handleRetryStage}
            onMainMenu={handleMainMenu}
          />
        </LazyScreen>
      )}

      {/* OLYMPIC 3-JUDGE SCORECARD (Champion Bouts Only) */}
      {openedRef.current.judges && (
        <LazyScreen fallback={<ModalLoading />} resetKey={pendingJudgeBout}>
          <JudgesScorecardModal
            evaluation={pendingJudgeBout?.evaluation ?? null}
            boutPoints={pendingJudgeBout?.record?.totalPoints ?? 0}
            isFinalBoss={Boolean(
              pendingJudgeBout?.node.isBoss ||
                (pendingJudgeBout && pendingJudgeBout.node.nextIds.length === 0)
            )}
            nextStopLabel={
              pendingJudgeBout?.node.nextIds[0]
                ? TOURNAMENT_LADDER_NODES.find((n) => n.id === pendingJudgeBout.node.nextIds[0])
                    ?.shortStopLabel
                : undefined
            }
            onAdvanceOnWin={() => handleLeaveJudges('next')}
            onRematchOnLoss={() => handleLeaveJudges('rematch')}
            onReturnToMapOnLoss={() => handleLeaveJudges('next')}
            onChangeLoadout={() => handleLeaveJudges('loadout')}
            portraitSync={portraitSync}
            fighterName={activePlayerSkin.name}
            fighterCardSrc={ROSTER_CARD_ART[activePlayerSkin.id]}
          />
        </LazyScreen>
      )}

      {/* HOW TO PLAY */}
      {openedRef.current.help && (
        <LazyScreen fallback={<ModalLoading />} resetKey={showHelp}>
          <HowToPlayModal isOpen={showHelp} onClose={() => setShowHelp(false)} />
        </LazyScreen>
      )}

      {/* RECORDS */}
      {openedRef.current.records && (
        <LazyScreen fallback={<ModalLoading />} resetKey={showHallOfFame}>
          <HallOfFameModal
            isOpen={showHallOfFame}
            onClose={() => setShowHallOfFame(false)}
            bestRecords={bestRecords}
            unlockedAchievementIds={unlockedAchievementIds}
            tournamentsWon={tournamentsWon}
            activeSkin={activePlayerSkin}
            onEditLoadout={() => {
              setShowHallOfFame(false);
              if (gameState === 'TOURNAMENT_LADDER') setDietReturn('ladder');
              setWhoReturn(gameState === 'SELECT_DIET' || gameState === 'TOURNAMENT_LADDER' ? gameState : null);
              handleOpenMealProfile('skin');
            }}
            onClearRecords={() => {
              setBestRecords([]);
              clearRecords();
            }}
          />
        </LazyScreen>
      )}

      {/* SPECIMEN INSPECT */}
      {openedRef.current.inspect && (
        <LazyScreen fallback={<ModalLoading />} resetKey={showInspectModal}>
          <SpecimenInspectModal
            isOpen={showInspectModal}
            onClose={() => setShowInspectModal(false)}
            mealProfile={selectedDiet}
            playerSkinId={playerSkinId}
            latestRecord={lastSnipRecord || bestRecords[0] || null}
            onSelectStarter={(sideId) => {
              sounds.playMealSelect('side', sideId);
              triggerHaptic([14]);
              const next = { ...mealSelection, sideId };
              setMealSelection(next);
              saveMealSelection(next);
            }}
            onEditLoadout={handleOpenMealProfile}
            onStartPrecisionTrial={() => handleStartMatch('PRECISION_SNIP')}
          />
        </LazyScreen>
      )}

      {/* THE CONVEYOR (Who · Eat · Where · Shit) */}
      {showAppNav && (
        <BottomNavBar
          activeTab={activeBottomTab}
          dimmed={showInspectModal}
          onSelectRoster={() => {
            sounds.playPlonkTransition(0.68);
            setShowInspectModal(false);
            setShowHallOfFame(false);
            if (gameState === 'TOURNAMENT_LADDER') setDietReturn('ladder');
            setWhoReturn(gameState === 'SELECT_DIET' || gameState === 'TOURNAMENT_LADDER' ? gameState : null);
            goBackTo('CHARACTER_SELECT');
          }}
          onSelectMenu={() => {
            cancelBoutTimers();
            sounds.playPlonkTransition(0.68);
            setShowInspectModal(false);
            setShowHallOfFame(false);
            setDietReturn('conveyor');
            goBackTo('SELECT_DIET');
          }}
          onSelectMap={() => {
            cancelBoutTimers();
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
