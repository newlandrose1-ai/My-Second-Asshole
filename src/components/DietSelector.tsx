import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Store,
  Utensils
} from 'lucide-react';
import {
  Competitor,
  ComposedMealProfile,
  GameMode,
  MealCategory,
  MealComponent,
  MealSelection,
  PlayerSkinId
} from '../types/game';
import { MEAL_DRINKS, MEAL_MAINS, MEAL_SIDES, getPlayerSkin } from '../utils/gameData';
import { getDrinkToneMeta } from '../utils/pooColor';
import { sounds, triggerHaptic } from '../utils/audio';
import { CharacterPortraitCircle, RivalAvatar } from './GameIcons';
import { IsometricMealSpriteCanvas } from './IsometricMealSpriteCanvas';
import { RotatableSpecimenStage } from './RotatableSpecimenStage';

interface DietSelectorProps {
  gameMode: GameMode;
  onChangeMode?: (mode: GameMode) => void;
  playerSkinId: PlayerSkinId;
  onSelectPlayerSkin: (skinId: PlayerSkinId) => void;
  mealSelection: MealSelection;
  mealProfile: ComposedMealProfile;
  onUpdateSelection: (next: MealSelection) => void;
  onConfirm: () => void;
  onChangeFighter?: () => void;
  onOpenInspect?: () => void;
  onBack: () => void;
  backLabel?: string;
  isMidRound?: boolean;
  stageTitle?: string;
  nextOpponent?: Competitor;
  /** What the match will really use, fighter quirks included. Drives the warnings. */
  effectiveStats?: Pick<
    ComposedMealProfile,
    'tensileStrengthMult' | 'tensionRiseMult' | 'slapRiskMod' | 'cooldownMult'
  >;
  focusedCourse?: MealCategory;
  onFocusedCourseChange?: (course: MealCategory) => void;
  ngxActive?: boolean;
}

interface ScreenThemeConfig {
  boardNum: string;
  codePrefix: string;
  label: string;
  stationName: string;
}

const SCREEN_META: Record<MealCategory, ScreenThemeConfig> = {
  side: {
    boardNum: '1',
    codePrefix: 'A',
    label: 'Starters',
    stationName: 'FRY & CRUNCH BAR'
  },
  main: {
    boardNum: '2',
    codePrefix: 'B',
    label: 'Mains',
    stationName: 'HOT GRILL & BUNS'
  },
  drink: {
    boardNum: '3',
    codePrefix: 'C',
    label: 'Drinks',
    stationName: 'COLOUR TONE FOUNTAIN'
  }
};

const BAR_FILL = 'linear-gradient(90deg, #c9973f 0%, #c0392b 100%)';

const CourseDivider = () => (
  <div className="flex items-center gap-2" aria-hidden="true">
    <span className="h-[2px] flex-1 bg-[#c9973f]" />
    <span className="block w-2 h-2 rotate-45 bg-[#c0392b] border border-[#6e1f14] shrink-0" />
    <span className="h-[2px] flex-1 bg-[#c9973f]" />
  </div>
);

interface MenuEffect {
  short: string;
  good: boolean;
  size: number;
}

/** Everything a dish does, biggest effect first, each marked as helping or hurting. */
function listMenuEffects(item: MealComponent): MenuEffect[] {
  const e = item.effects;
  const effects: MenuEffect[] = [];
  const add = (mult: number | undefined, label: string, lowerIsBetter = false) => {
    if (mult === undefined || mult === 1) return;
    const pct = Math.round((mult - 1) * 100);
    effects.push({
      short: `${pct >= 0 ? '+' : ''}${pct}% ${label}`,
      good: lowerIsBetter ? mult < 1 : mult > 1,
      size: Math.abs(mult - 1)
    });
  };
  add(e.pushSpeedMult, 'push');
  add(e.tensileStrengthMult, 'grip');
  add(e.bonusWeightMult, 'mass');
  add(e.fartVentMult, 'vent');
  add(e.qualityGainMult, 'grade');
  add(e.scoreMult, 'score');
  add(e.slapBonusMult, 'slap bonus');
  add(e.girthScale, 'girth');
  add(e.tensionRiseMult, 'tension', true);
  add(e.cooldownMult, 'relief');
  if (e.slapRiskMod) {
    effects.push({
      short: `${e.slapRiskMod > 0 ? '+' : ''}${e.slapRiskMod}% risk`,
      good: e.slapRiskMod < 0,
      size: Math.abs(e.slapRiskMod) / 100
    });
  }
  return effects.sort((a, b) => b.size - a.size);
}

/** The dish's best point, for the right-hand column. */
function getPrimaryMenuReadout(item: MealComponent): string {
  const best = listMenuEffects(item).find((effect) => effect.good);
  return best ? best.short.replace(/ (\w)/, (_, c: string) => ` ${c.toUpperCase()}`) : 'Balanced';
}

/** Best point and worst point side by side. */
function getShortMenuEffect(item: MealComponent): string {
  const effects = listMenuEffects(item);
  const best = effects.find((effect) => effect.good);
  const worst = effects.find((effect) => !effect.good);
  return [best?.short, worst?.short].filter(Boolean).join(' · ') || 'Balanced';
}

/** A build dish leans the order its own way a bit harder. */
const BUILD_LEAN = 0.25;

/** Which way the whole order leans. */
function computeMealLean(profile: ComposedMealProfile): Array<[string, number]> {
  let power = 0;
  let vent = 0;
  let grip = 0;
  for (const { effects: e, buildArchetype } of [profile.main, profile.drink, profile.side]) {
    power += (e.pushSpeedMult ?? 1) - 1 + ((e.bonusWeightMult ?? 1) - 1);
    vent +=
      (e.fartVentMult ?? 1) - 1 + (1 - (e.tensionRiseMult ?? 1)) + ((e.cooldownMult ?? 1) - 1) * 0.5;
    grip += (e.tensileStrengthMult ?? 1) - 1 - (e.slapRiskMod ?? 0) / 100;
    if (buildArchetype === 'powerhouse') power += BUILD_LEAN;
    if (buildArchetype === 'vent') vent += BUILD_LEAN;
    if (buildArchetype === 'grip') grip += BUILD_LEAN;
  }
  return [
    ['POWER', power],
    ['VENT', vent],
    ['GRIP', grip]
  ];
}

/** What the whole order adds up to, in two words. */
function getBuildName(profile: ComposedMealProfile): string {
  const [[top, first], [, second]] = computeMealLean(profile).sort((a, b) => b[1] - a[1]);
  if (first < 0.55) return 'BALANCED';
  if (first - second < 0.12) return 'HYBRID';
  return top === 'POWER' ? 'POWERHOUSE' : top === 'VENT' ? 'VENT MASTER' : 'GRIP LOCK';
}

interface BuildBarMetric {
  key: string;
  label: string;
  pct: number;
  readout: string;
}

function computeBuildBars(profile: ComposedMealProfile): BuildBarMetric[] {
  const clampPct = (v: number) => Math.max(12, Math.min(100, Math.round(v)));

  const flowPct = clampPct(((profile.pushSpeedMult - 0.78) / (1.58 - 0.78)) * 100);
  const gripPct = clampPct(((profile.tensileStrengthMult - 0.75) / (1.72 - 0.75)) * 100);
  const bulkRaw = profile.bonusWeightMult * 0.7 + profile.girthScale * 0.3;
  const bulkPct = clampPct(((bulkRaw - 0.88) / (1.6 - 0.88)) * 100);
  const controlRaw =
    profile.qualityGainMult * 0.44 +
    Math.min(1.5, profile.cooldownMult) * 0.28 +
    (2 - profile.tensionRiseMult) * 0.28 -
    profile.slapRiskMod * 0.008;
  const controlPct = clampPct(((controlRaw - 0.72) / (1.42 - 0.72)) * 100);

  return [
    {
      key: 'flow',
      label: 'Flow Speed',
      pct: flowPct,
      readout: `${profile.pushSpeedMult.toFixed(2)}x`
    },
    {
      key: 'grip',
      label: 'Snap Grip',
      pct: gripPct,
      readout: `${profile.tensileStrengthMult.toFixed(2)}x`
    },
    {
      key: 'bulk',
      label: 'Bulk & Girth',
      pct: bulkPct,
      readout: `${profile.bonusWeightMult.toFixed(2)}x`
    },
    {
      key: 'control',
      label: 'Grade Control',
      pct: controlPct,
      readout: `${profile.qualityGainMult.toFixed(2)}x`
    }
  ];
}

export const DietSelector: React.FC<DietSelectorProps> = ({
  gameMode,
  playerSkinId,
  mealSelection,
  mealProfile,
  onUpdateSelection,
  onConfirm,
  onChangeFighter,
  onOpenInspect,
  onBack,
  backLabel,
  isMidRound = false,
  nextOpponent,
  effectiveStats,
  focusedCourse: savedCourse,
  onFocusedCourseChange,
  ngxActive = false
}) => {
  const onMenu = (items: MealComponent[]) => items.filter((item) => ngxActive || !item.ngx);
  const sides = onMenu(MEAL_SIDES);
  const mains = onMenu(MEAL_MAINS);
  const drinks = onMenu(MEAL_DRINKS);
  const [localCourse, setLocalCourse] = useState<MealCategory>(savedCourse ?? 'side');
  const focusedCourse = savedCourse ?? localCourse;
  const setFocusedCourse = (course: MealCategory) => {
    setLocalCourse(course);
    onFocusedCourseChange?.(course);
  };
  const [comboDevoured, setComboDevoured] = useState<boolean>(isMidRound);
  const [selectBurstTick, setSelectBurstTick] = useState<number>(0);
  const [panelFlipTick, setPanelFlipTick] = useState<Record<MealCategory, number>>({
    side: 0,
    main: 0,
    drink: 0
  });
  const [panelSwipeDir, setPanelSwipeDir] = useState<Record<MealCategory, 'next' | 'prev' | null>>({
    side: null,
    main: null,
    drink: null
  });
  const [panelOffsetX, setPanelOffsetX] = useState<Record<MealCategory, number>>({
    side: 0,
    main: 0,
    drink: 0
  });
  const [isWideViewport, setIsWideViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [feastState, setFeastState] = useState<{
    biteStage: number;
    burstTick: number;
    foodStamp: string;
    drinkStamp: string;
    launchAfter: boolean;
  } | null>(null);

  const eatTimersRef = useRef<number[]>([]);
  const panelRefs = useRef<Record<MealCategory, HTMLDivElement | null>>({
    side: null,
    main: null,
    drink: null
  });
  const swipeGestureRef = useRef<{
    active: boolean;
    courseKey: MealCategory | null;
    pointerId: number;
    startX: number;
    startY: number;
    axis: 'x' | 'y' | null;
  }>({ active: false, courseKey: null, pointerId: -1, startX: 0, startY: 0, axis: null });

  const activeSkin = getPlayerSkin(playerSkinId);
  const drinkTone = getDrinkToneMeta(mealProfile.drink.id);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsWideViewport(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const clearEatTimers = () => {
    eatTimersRef.current.forEach((id) => window.clearTimeout(id));
    eatTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearEatTimers();
  }, []);

  const mealCategories: Array<{
    key: MealCategory;
    items: MealComponent[];
    selectedId: string;
  }> = [
    { key: 'side', items: sides, selectedId: mealSelection.sideId },
    { key: 'main', items: mains, selectedId: mealSelection.mainId },
    { key: 'drink', items: drinks, selectedId: mealSelection.drinkId }
  ];

  const onABuild = [mealProfile.main, mealProfile.drink, mealProfile.side].some((item) => item.buildArchetype);

  const handleSelectItem = (item: MealComponent) => {
    clearEatTimers();
    setFeastState(null);
    setComboDevoured(isMidRound);
    setFocusedCourse(item.category);
    sounds.playMealSelect(item.category, item.id);
    triggerHaptic([14]);
    setSelectBurstTick((t) => t + 1);
    if (item.category === 'main') {
      onUpdateSelection({ ...mealSelection, mainId: item.id });
    } else if (item.category === 'drink') {
      onUpdateSelection({ ...mealSelection, drinkId: item.id });
    } else {
      onUpdateSelection({ ...mealSelection, sideId: item.id });
    }
  };

  const handleRandomizeCombo = () => {
    if (feastState) return;
    const pickDifferent = (items: MealComponent[], currentId: string): MealComponent => {
      // Builds are all or nothing, so the dice only roll them if you're already on one
      const pool = items.filter((item) => item.id !== currentId && (onABuild || !item.buildArchetype));
      const list = pool.length > 0 ? pool : items;
      return list[Math.floor(Math.random() * list.length)];
    };
    const nextSide = pickDifferent(sides, mealSelection.sideId);
    const nextMain = pickDifferent(mains, mealSelection.mainId);
    const nextDrink = pickDifferent(drinks, mealSelection.drinkId);

    clearEatTimers();
    setFeastState(null);
    setComboDevoured(isMidRound);
    sounds.playPlonkTransition(0.76);
    triggerHaptic([18, 22]);
    setSelectBurstTick((t) => t + 1);
    setPanelFlipTick((prev) => ({
      side: prev.side + 1,
      main: prev.main + 1,
      drink: prev.drink + 1
    }));
    setPanelSwipeDir({ side: 'next', main: 'next', drink: 'next' });
    onUpdateSelection({
      sideId: nextSide.id,
      mainId: nextMain.id,
      drinkId: nextDrink.id
    });
  };

  const navigateMenuBy = (courseKey: MealCategory, delta: -1 | 1) => {
    if (feastState) return;
    const cat = mealCategories.find((c) => c.key === courseKey);
    if (!cat || cat.items.length === 0) return;
    const curIndex = Math.max(
      0,
      cat.items.findIndex((i) => i.id === cat.selectedId)
    );
    const nextIndex = (curIndex + delta + cat.items.length) % cat.items.length;
    setPanelSwipeDir((prev) => ({ ...prev, [courseKey]: delta > 0 ? 'next' : 'prev' }));
    setPanelFlipTick((prev) => ({ ...prev, [courseKey]: prev[courseKey] + 1 }));
    handleSelectItem(cat.items[nextIndex]);
  };

  const jumpToMenuIndex = (courseKey: MealCategory, targetIndex: number) => {
    if (feastState) return;
    const cat = mealCategories.find((c) => c.key === courseKey);
    if (!cat || !cat.items[targetIndex]) return;
    const curIndex = Math.max(
      0,
      cat.items.findIndex((i) => i.id === cat.selectedId)
    );
    if (curIndex === targetIndex) {
      setFocusedCourse(courseKey);
      return;
    }
    setPanelSwipeDir((prev) => ({
      ...prev,
      [courseKey]: targetIndex > curIndex ? 'next' : 'prev'
    }));
    setPanelFlipTick((prev) => ({ ...prev, [courseKey]: prev[courseKey] + 1 }));
    handleSelectItem(cat.items[targetIndex]);
  };

  const triggerComboFeast = (launchAfter: boolean) => {
    if (feastState) return;
    clearEatTimers();

    const crunchy =
      new Set(['corn_cup', 'chili_crisps', 'oat_seeds', 'chilli_crisp', 'grip_gummies']).has(mealProfile.side.id) ||
      mealProfile.main.id === 'rye_braid';
    const fizzy = new Set(['prune_fizz', 'chili_cooler', 'blue_slushie', 'prune_soda']).has(
      mealProfile.drink.id
    );

    const foodStamps = crunchy
      ? ['TRIPLE CHOMP!', 'CRISP SHRED!', 'DEVOUR ALL 3!', 'OBLITERATED!']
      : ['TRIPLE BITE!', 'SAVAGE CHOMP!', 'DEVOUR ALL 3!', 'DEVOURED CLEAN!'];
    const drinkStamps = fizzy
      ? ['GULP!', 'BIG SIP!', 'ICE CRUSH!', 'DRAINED DRY!']
      : ['SLURP!', 'MEGA GULP!', 'BOTTOMS UP!', 'DRAINED DRY!'];

    const runBite = (biteIdx: number) => {
      sounds.playChompBite(biteIdx, crunchy);
      sounds.playSlurpSip(biteIdx, fizzy);
      triggerHaptic(biteIdx === 3 ? [48, 22, 68] : [40, 20, 48]);

      setFeastState({
        biteStage: biteIdx + 1,
        burstTick: Date.now() + biteIdx,
        foodStamp: foodStamps[biteIdx],
        drinkStamp: drinkStamps[biteIdx],
        launchAfter
      });
    };

    runBite(0);
    eatTimersRef.current.push(window.setTimeout(() => runBite(1), 220));
    eatTimersRef.current.push(window.setTimeout(() => runBite(2), 440));
    eatTimersRef.current.push(window.setTimeout(() => runBite(3), 660));
    eatTimersRef.current.push(
      window.setTimeout(() => {
        setFeastState(null);
        setComboDevoured(true);
        sounds.playStepUnlock();
        setSelectBurstTick((t) => t + 1);
        if (launchAfter) {
          onConfirm();
        }
      }, 920)
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A focused button or field keeps its own keys
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target?.tagName ?? '')) {
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        navigateMenuBy(focusedCourse, -1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        navigateMenuBy(focusedCourse, 1);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        if (feastState) return;
        if (!isMidRound && !comboDevoured) {
          triggerComboFeast(true);
        } else {
          onConfirm();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const primaryActionLabel = isMidRound
    ? 'Save & Return to Shit'
    : feastState
    ? `Devouring Order (${feastState.biteStage}/4)...`
    : !comboDevoured
    ? 'Devour & Go to Where'
    : 'Go to Where';

  const handleBottomCta = () => {
    if (feastState) return;
    if (isMidRound) {
      onConfirm();
      return;
    }
    if (!comboDevoured) {
      triggerComboFeast(true);
      return;
    }
    onConfirm();
  };

  const comboCode = (() => {
    const sIdx = Math.max(0, sides.findIndex((i) => i.id === mealSelection.sideId)) + 1;
    const mIdx = Math.max(0, mains.findIndex((i) => i.id === mealSelection.mainId)) + 1;
    const dIdx = Math.max(0, drinks.findIndex((i) => i.id === mealSelection.drinkId)) + 1;
    return `#A${sIdx}-B${mIdx}-C${dIdx}`;
  })();

  const resolvedBackLabel = backLabel || (isMidRound ? 'Shit' : 'Who');
  const buildBars = computeBuildBars(mealProfile);
  const mealLean = computeMealLean(mealProfile);
  const matchStats = effectiveStats ?? mealProfile;
  const warnings = [
    matchStats.tensileStrengthMult < 0.8 || matchStats.tensionRiseMult > 1.35
      ? '⚠ SNAP RISK HIGH'
      : null,
    matchStats.slapRiskMod >= 15 ? '⚠ SLAP MAGNET' : null,
    matchStats.cooldownMult < 0.85 ? '⚠ SLOW RELIEF' : null
  ].filter((text): text is string => text !== null);

  const renderFastFoodBoard = (courseKey: MealCategory) => {
    const cat = mealCategories.find((c) => c.key === courseKey);
    if (!cat) return null;

    const meta = SCREEN_META[courseKey];
    const activeIndex = Math.max(
      0,
      cat.items.findIndex((i) => i.id === cat.selectedId)
    );
    const selectedItem = cat.items[activeIndex] || cat.items[0];
    const isFocused = focusedCourse === courseKey;

    const flipAnimClass =
      panelSwipeDir[courseKey] === 'next'
        ? 'animate-menu-flip-next'
        : panelSwipeDir[courseKey] === 'prev'
        ? 'animate-menu-flip-prev'
        : '';

    const offsetX = panelOffsetX[courseKey] || 0;
    const modelSize = isWideViewport ? 98 : 92;

    const onPanelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (feastState) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, [data-iso-spin="true"]')) return;
      setFocusedCourse(courseKey);
      swipeGestureRef.current = {
        active: true,
        courseKey,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        axis: null
      };
    };

    const onPanelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const g = swipeGestureRef.current;
      if (!g.active || g.courseKey !== courseKey || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (!g.axis) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          g.axis = 'x';
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        } else if (Math.abs(dy) > 10) {
          g.axis = 'y';
          g.active = false;
          return;
        }
      }
      if (g.axis === 'x') {
        const clamped = Math.max(-72, Math.min(72, dx));
        setPanelOffsetX((prev) => ({ ...prev, [courseKey]: clamped }));
      }
    };

    const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
      const g = swipeGestureRef.current;
      if (!g.active || g.courseKey !== courseKey || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.startX;
      const wasHorizontal = g.axis === 'x';
      g.active = false;
      g.courseKey = null;
      g.axis = null;
      setPanelOffsetX((prev) => ({ ...prev, [courseKey]: 0 }));
      if (wasHorizontal && Math.abs(dx) >= 36) {
        navigateMenuBy(courseKey, dx < 0 ? 1 : -1);
      }
    };

    return (
      <div
        key={courseKey}
        ref={(el) => {
          panelRefs.current[courseKey] = el;
        }}
        onClick={() => setFocusedCourse(courseKey)}
        className={`card-frame shrink-0 w-[88%] sm:w-[74%] md:w-auto snap-center overflow-hidden flex flex-col text-[#2b211c] ${
          isFocused ? 'card-frame-selected' : ''
        }`}
      >
        <div className="relative z-10 p-4 sm:p-[18px] flex flex-col gap-2.5 flex-1">
          {/* Board Header Strip */}
          <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-2">
              <span className="gold-seal w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-display font-extrabold leading-none tabular-nums shrink-0">
                {meta.boardNum}
              </span>
              <span className="text-base name-treatment leading-none truncate">
                {meta.label}
              </span>
            </div>
            <span className="text-[10px] font-mono font-semibold text-[#5c4a40] tracking-wider truncate min-w-0">
              {meta.stationName}
            </span>
          </div>
            <CourseDivider />
          </div>

          {/* Featured Dish Spotlight (swipeable) */}
          <div
            onPointerDown={onPanelPointerDown}
            onPointerMove={onPanelPointerMove}
            onPointerUp={finishSwipe}
            onPointerCancel={finishSwipe}
            className="card-frame-sm select-none touch-pan-y cursor-grab active:cursor-grabbing p-2.5"
          >
            <div
              key={`${courseKey}-${selectedItem.id}-${panelFlipTick[courseKey]}`}
              style={
                offsetX !== 0
                  ? {
                      transform: `translate3d(${offsetX}px, 0, 0)`,
                      transition: 'none'
                    }
                  : { transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)' }
              }
              className={`flex items-center gap-2 ${flipAnimClass}`}
            >
              <button
                type="button"
                disabled={Boolean(feastState)}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateMenuBy(courseKey, -1);
                }}
                aria-label={`Previous ${meta.label}`}
                className="w-11 h-12 rounded-lg bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-[#6e1f14] flex items-center justify-center cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 transition-colors shadow-[0_2px_0_rgba(74,46,32,0.22)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                data-iso-spin="true"
                className="relative shrink-0 rounded-lg flex items-center justify-center border border-[#c9973f] shadow-[inset_0_0_0_2px_#fffaf0,inset_0_0_0_3px_#c0392b]"
                style={{
                  width: modelSize,
                  height: modelSize - 10,
                  background:
                    'radial-gradient(circle at 50% 54%, #fffaf0 0%, #f7ecd2 58%, #f1e4ce 100%)',
                  filter: 'drop-shadow(0 6px 8px rgba(74, 46, 32, 0.28))'
                }}
              >
                <IsometricMealSpriteCanvas
                  itemId={selectedItem.id}
                  category={selectedItem.category}
                  size={modelSize}
                  interactive={true}
                  showPedestal={true}
                  spinSpeed={0.95}
                  selectBurstTick={selectBurstTick}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[10px] font-mono text-[#5c4a40] tabular-nums">
                  Item {meta.codePrefix}{activeIndex + 1} · Selected
                </div>
                <h3 className="text-sm sm:text-[15px] name-treatment leading-tight line-clamp-2">
                  {selectedItem.name}
                </h3>
                <div className="text-[11px] font-mono font-bold truncate text-[#c0392b]">
                  {selectedItem.poopTraitLabel}
                </div>
                <div className="text-[10px] leading-snug text-[#5c4a40] line-clamp-2">
                  {selectedItem.specialTrait}
                </div>
                {selectedItem.ngx && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {selectedItem.buildArchetype ? (
                      <span className="build-chip px-1.5 py-0.5 rounded text-[9px] font-mono font-black">
                        ◆ BUILD {selectedItem.buildArchetype.toUpperCase()}
                      </span>
                    ) : (
                      <span className="ngx-food-chip px-1.5 py-0.5 rounded bg-[#c0392b] text-[#fffaf0] text-[9px] font-mono font-black">
                        ◆ NGX
                      </span>
                    )}
                    {listMenuEffects(selectedItem).map((effect) => (
                      <span
                        key={effect.short}
                        className={`px-1.5 py-0.5 rounded border bg-[#fffaf0] text-[9px] font-mono font-bold tabular-nums ${
                          effect.good ? 'border-[#256f49] text-[#1d5c3a]' : 'border-[#c0392b] text-[#a93226]'
                        }`}
                      >
                        {effect.short}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={Boolean(feastState)}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateMenuBy(courseKey, 1);
                }}
                aria-label={`Next ${meta.label}`}
                className="w-11 h-12 rounded-lg bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-[#6e1f14] flex items-center justify-center cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 transition-colors shadow-[0_2px_0_rgba(74,46,32,0.22)]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Real Fast Food Menu Item Rows (#1–#4) with right-aligned "price"/stat column */}
          <div className="flex flex-col gap-1.5 flex-1">
            {cat.items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const isDrink = item.category === 'drink';
              const tone = isDrink ? getDrinkToneMeta(item.id) : null;
              const startsBuilds = Boolean(item.buildArchetype) && !cat.items[idx - 1]?.buildArchetype;
              return (
                <React.Fragment key={item.id}>
                {startsBuilds && (
                  <div className="flex items-center gap-2 px-1 pt-1" aria-hidden="true">
                    <span className="h-[2px] flex-1 bg-[#c9973f]" />
                    <span className="text-[9px] font-mono font-black tracking-widest text-[#6e1f14]">
                      ◆ BUILD — RISK / REWARD
                    </span>
                    <span className="h-[2px] flex-1 bg-[#c9973f]" />
                  </div>
                )}
                <button
                  type="button"
                  disabled={Boolean(feastState)}
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToMenuIndex(courseKey, idx);
                  }}
                  className={`menu-row w-full min-h-[44px] px-2.5 py-1.5 rounded-[10px] border-2 text-left flex items-center justify-between gap-2 transition-[transform,background-color,border-color] duration-150 [content-visibility:auto] [contain-intrinsic-size:auto_44px] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] disabled:opacity-60 ${item.buildArchetype ? 'build-food-row ' : ''}${
                    isSelected
                      ? 'bg-[#fffaf0] border-[#c9973f] text-[#2b211c] -translate-y-px shadow-[inset_6px_0_0_#c0392b,inset_0_0_0_1px_#c0392b,0_4px_0_rgba(74,46,32,0.22)]'
                      : 'bg-[#fffaf0]/70 hover:bg-[#fffaf0] border-[#d8c39a] text-[#2b211c] shadow-[0_2px_0_rgba(74,46,32,0.14)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                        isSelected ? 'gold-seal rounded-full' : 'rounded-md bg-[#f7ecd2] border border-[#c9973f] text-[#6e1f14]'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : `${meta.codePrefix}${idx + 1}`}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {tone && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                            style={{ backgroundColor: tone.swatchHex }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-xs font-display font-bold leading-tight truncate text-[#2b211c]">
                          {item.shortName}
                        </span>
                        {item.buildArchetype && (
                          <span className="build-chip px-1 py-px rounded text-[8px] font-mono font-black shrink-0">
                            ◆ BUILD
                          </span>
                        )}
                        {item.ngx && !item.buildArchetype && (
                          <span className="ngx-food-chip px-1 py-px rounded bg-[#c0392b] text-[#fffaf0] text-[8px] font-mono font-black shrink-0">
                            ◆ NGX
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-[#5c4a40] truncate leading-tight mt-0.5">
                        {getShortMenuEffect(item)}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[10.5px] font-mono font-bold whitespace-nowrap shrink-0 tabular-nums ${
                      isSelected ? 'text-[#c0392b]' : 'text-[#6e1f14]'
                    }`}
                  >
                    {getPrimaryMenuReadout(item)}
                  </span>
                </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const isFeasting = Boolean(feastState);
  const feastShakeClass = isFeasting
    ? feastState!.biteStage % 2 === 1
      ? 'animate-chomp-shake-a'
      : 'animate-chomp-shake-b'
    : '';
  const trayModelSize = isWideViewport ? 86 : 72;

  return (
    <div className="max-w-5xl lg:max-w-7xl mx-auto w-full flex flex-col gap-3.5 sm:gap-4">
      {/* 1. OVERHEAD FAST FOOD AWNING & MARQUEE HEADER */}
      <header className="order-0 card-frame overflow-hidden">
        <div className="fastfood-awning-strip h-2.5 w-full" aria-hidden="true" />
        <div className="bg-[#c0392b] px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[inset_0_-3px_0_#c9973f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 rounded-xl bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-xs font-bold text-[#6e1f14] inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 whitespace-nowrap transition-colors shadow-[0_3px_0_rgba(74,46,32,0.35)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{resolvedBackLabel}</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#f6e59d] shrink-0" />
                <h2 className="text-lg sm:text-2xl name-treatment text-[#fffaf0] leading-none truncate">
                  Eat — Fast Food Menu
                </h2>
              </div>
              <p className="text-[11px] font-mono text-[#fffaf0]/85 truncate mt-0.5 tabular-nums">
                Combo {comboCode} · Drinks shift poo colour tone · Pick 3 courses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {nextOpponent && gameMode === 'TOURNAMENT' && (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#fffaf0] border-2 border-[#c9973f] text-xs font-mono text-[#2b211c]">
                <span className="text-[#5c4a40]">vs</span>
                <RivalAvatar competitorId={nextOpponent.id} className="w-4 h-4 shrink-0" />
                <strong className="text-[#a93226] truncate max-w-[10rem]">{nextOpponent.name}</strong>
              </div>
            )}

            <button
              type="button"
              disabled={isFeasting}
              onClick={handleRandomizeCombo}
              className="min-h-[44px] px-3 rounded-xl bg-[#f6e59d] hover:bg-[#fff3c4] border-2 border-[#6e1f14] text-[#6e1f14] text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-95 transition-[transform,background-color] shadow-[0_3px_0_rgba(74,46,32,0.4)] disabled:opacity-60 whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random Combo</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. THREE ILLUMINATED FAST FOOD MENU BOARDS */}
      <section aria-label="Fast food menu boards" className="order-2 md:order-1 space-y-2">
        {/* Mobile Board Jump Strip */}
        <div className="grid grid-cols-3 gap-1.5 md:hidden">
          {(['side', 'main', 'drink'] as MealCategory[]).map((courseKey) => {
            const meta = SCREEN_META[courseKey];
            const isFocus = focusedCourse === courseKey;
            const pickedItem =
              courseKey === 'side'
                ? mealProfile.side
                : courseKey === 'main'
                ? mealProfile.main
                : mealProfile.drink;
            return (
              <button
                key={courseKey}
                type="button"
                onClick={() => {
                  setFocusedCourse(courseKey);
                  panelRefs.current[courseKey]?.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest'
                  });
                }}
                className={`min-h-[44px] px-2 py-1.5 rounded-[10px] border-2 text-left transition-[transform,background-color,border-color] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] ${
                  isFocus
                    ? 'bg-[#fffaf0] border-[#c9973f] text-[#2b211c] shadow-[inset_0_-5px_0_#c0392b,0_3px_0_rgba(74,46,32,0.22)]'
                    : 'bg-[#f7ecd2] border-[#d8c39a] text-[#5c4a40] shadow-[0_2px_0_rgba(74,46,32,0.14)]'
                }`}
              >
                <div className="text-[10px] font-mono font-bold opacity-75">
                  {meta.boardNum}. {meta.label}
                </div>
                <div className="text-[11px] font-display font-bold truncate">
                  {pickedItem.shortName}
                </div>
              </button>
            );
          })}
        </div>

        {/* Horizontal Snap Carousel on Mobile / 3 Overhead Menu Boards on Desktop */}
        <div className="flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-3 md:gap-3.5 md:overflow-visible">
          {renderFastFoodBoard('side')}
          {renderFastFoodBoard('main')}
          {renderFastFoodBoard('drink')}
        </div>
      </section>

      {/* 3. PICKUP COUNTER: Live 3D Poo Monitor (Left) + Thermal Diner Order Slip (Right) */}
      <div className="order-1 md:order-2 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* LEFT: Live 3D Poo Preview + Colour Tone Blend Readout + 4 Backlit Bars */}
        <section className="lg:col-span-5 card-frame p-4 sm:p-5 flex flex-col justify-between gap-2.5 text-[#2b211c]">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#a93226] truncate">
                Live Poo Preview · {mealProfile.bestFor}
              </div>
              <h3 className="text-base name-treatment leading-tight truncate">
                {mealProfile.rpgArchetype}
              </h3>
              {ngxActive && (
                <div className="build-chip inline-flex max-w-full truncate mt-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-black tracking-wider">
                  BUILD: {getBuildName(mealProfile)}
                </div>
              )}
              <div className="mt-1.5 space-y-1 w-52 max-w-full">
                {mealLean.map(([label, lean]) => (
                  <div
                    key={label}
                    className="flex items-center gap-1.5 text-[9px] font-mono font-black text-[#5c4a40]"
                  >
                    <span className="w-9">{label}</span>
                    <span className="flex-1 h-1.5 rounded bg-[#eadfc6] border border-[#d8c39a] overflow-hidden">
                      <span
                        className="block h-full w-full origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0, Math.min(100, lean * 55)) / 100})`,
                          background: BAR_FILL
                        }}
                      />
                    </span>
                    <span className="w-10 text-right tabular-nums text-[#6e1f14]">
                      {lean >= 0 ? '+' : ''}
                      {lean.toFixed(2)}
                    </span>
                  </div>
                ))}
                {warnings.map((text) => (
                  <div key={text} className="text-[9px] font-mono font-black text-[#a93226]">
                    {text}
                  </div>
                ))}
              </div>
            </div>
            <span className="gold-seal text-[11px] font-mono font-bold rounded-full px-2 py-0.5 shrink-0 whitespace-nowrap">
              {drinkTone.label}
            </span>
          </div>

          <CourseDivider />

          <div className="card-frame-sm relative z-10 overflow-hidden h-[220px] sm:h-[245px] p-1">
            <RotatableSpecimenStage
              mealProfile={mealProfile}
              playerSkinId={playerSkinId}
              variant="compact"
              active={true}
              onOpenFullscreen={onOpenInspect}
              className="w-full h-full"
            />
          </div>

          {/* Drink Colour Tone Formula Strip */}
          <div className="relative z-10 rounded-[10px] bg-[#fffaf0] border-2 border-[#c9973f] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] font-mono text-[#2b211c]">
            <div className="flex items-center gap-1.5 min-w-0 text-[#2b211c]">
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                style={{ backgroundColor: mealProfile.main.specimenColors[1] }}
                title={`Main Base: ${mealProfile.main.shortName}`}
              />
              <span className="truncate">{mealProfile.main.shortName}</span>
              <span className="opacity-50">+</span>
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                style={{ backgroundColor: drinkTone.swatchHex }}
                title={`Drink Tone: ${mealProfile.drink.shortName}`}
              />
              <span className="truncate">{drinkTone.label}</span>
            </div>
            <span
              className="w-12 h-3 rounded-sm border border-[#6e1f14]/60 shrink-0"
              style={{
                background: `linear-gradient(90deg, ${mealProfile.specimenColors[0]} 0%, ${mealProfile.specimenColors[1]} 50%, ${mealProfile.specimenColors[2]} 100%)`
              }}
              aria-label="Blended poo colour tone swatch"
            />
          </div>

          {/* 4 Compact Stat Bars */}
          <div className="relative z-10 grid grid-cols-2 gap-1.5">
            {buildBars.map((bar) => (
              <div
                key={bar.key}
                className="rounded-[10px] bg-[#fffaf0] border border-[#d8c39a] px-2.5 py-1.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono">
                  <span className="text-[#2b211c] font-semibold truncate">{bar.label}</span>
                  <span className="font-bold tabular-nums text-[#a93226]">{bar.readout}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#eadfc6] border border-[#d8c39a] overflow-hidden">
                  <div
                    className="h-full w-full origin-left rounded-full transition-transform duration-300"
                    style={{ transform: `scaleX(${bar.pct / 100})`, background: BAR_FILL }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* RIGHT: Thermal Diner Order Ticket + 3-Course Tray + Launch Action */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className={`order-ticket-paper rounded-2xl overflow-hidden flex flex-col ${feastShakeClass}`}>
            <div className="bg-[#c0392b] text-[#fffaf0] px-3.5 py-2 flex items-center justify-between gap-2 shadow-[inset_0_-3px_0_#c9973f]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-mono font-bold text-[#f6e59d] tabular-nums">
                  {comboCode}
                </span>
                <span className="text-sm name-treatment text-[#fffaf0] truncate">
                  {isFeasting
                    ? `Devouring Order · ${feastState!.biteStage}/4`
                    : comboDevoured
                    ? 'Order Cleared · Ready For Bowl'
                    : 'Your Order Tray'}
                </span>
              </div>

              {isFeasting ? (
                <div className="flex items-center gap-1.5" aria-label="Feast progress">
                  {[1, 2, 3, 4].map((pip) => (
                    <span
                      key={pip}
                      className={`w-2.5 h-2.5 rounded-full border border-[#fffaf0]/70 transition-[transform,background-color] ${
                        feastState!.biteStage >= pip ? 'bg-[#f6e59d] scale-115' : 'bg-[#fffaf0]/25'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerComboFeast(false)}
                  className="min-h-[44px] px-2.5 py-1 rounded-lg bg-[#f6e59d] hover:bg-[#fff3c4] border-2 border-[#6e1f14] text-[#6e1f14] text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-95 transition-[transform,background-color] whitespace-nowrap shadow-[0_3px_0_rgba(74,46,32,0.4)]"
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>{comboDevoured ? 'Eat Again' : 'Test Bite'}</span>
                </button>
              )}
            </div>

            <div className="order-ticket-perf h-2 w-full bg-[#c0392b]" aria-hidden="true" />

            <div className="p-3 sm:p-4 space-y-3">
              {/* 3-Course Tray Visual Row */}
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {([
                  { label: 'Starter', item: mealProfile.side, isDrink: false },
                  { label: 'Main', item: mealProfile.main, isDrink: false },
                  { label: 'Drink', item: mealProfile.drink, isDrink: true }
                ] as const).map(({ label, item, isDrink }) => (
                  <button
                    key={item.category}
                    type="button"
                    disabled={isFeasting}
                    onClick={() => {
                      setFocusedCourse(item.category);
                      panelRefs.current[item.category]?.scrollIntoView({
                        behavior: 'smooth',
                        inline: 'center',
                        block: 'nearest'
                      });
                    }}
                    className="card-frame-sm bg-[#fffaf0] hover:bg-[#f7ecd2] p-2.5 flex flex-col items-center text-center gap-1 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] transition-colors disabled:cursor-wait"
                  >
                    <div className="w-full flex items-center justify-center rounded-lg py-0.5">
                      <IsometricMealSpriteCanvas
                        itemId={item.id}
                        category={item.category}
                        size={trayModelSize}
                        interactive={false}
                        showPedestal={true}
                        spinSpeed={isFeasting ? 2.0 : 0.85}
                        biteStage={isFeasting ? feastState!.biteStage : 0}
                        biteBurstTick={isFeasting ? feastState!.burstTick : 0}
                        selectBurstTick={selectBurstTick}
                        eatingLabel={
                          isFeasting
                            ? isDrink
                              ? feastState!.drinkStamp
                              : feastState!.foodStamp
                            : undefined
                        }
                      />
                    </div>
                    <div className="w-full min-w-0">
                      <div className="text-[10px] font-mono text-[#7a6456]">{label}</div>
                      <div className="text-xs font-display font-bold text-[#2b211c] truncate">
                        {item.shortName}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Dotted Receipt Lines */}
              <div className="border-t border-dashed border-[#bfa888] pt-2.5 space-y-1 text-[11.5px] font-mono text-[#4a3a30]">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">1. {mealProfile.side.name}</span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {getPrimaryMenuReadout(mealProfile.side)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">2. {mealProfile.main.name}</span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {getPrimaryMenuReadout(mealProfile.main)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#2b211c]/45 shrink-0"
                      style={{ backgroundColor: drinkTone.swatchHex }}
                    />
                    <span className="truncate">3. {mealProfile.drink.name}</span>
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">{drinkTone.label}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Compact Active Fighter Strip */}
          <div className="card-frame px-5 py-3 flex items-center justify-between gap-3 text-[#2b211c]">
            <div className="flex items-center gap-3 min-w-0">
              <CharacterPortraitCircle
                skinId={activeSkin.id}
                className="w-11 h-11 shrink-0 border-2 border-[#c9973f] shadow-[0_0_0_2px_#c0392b]"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#a93226]">
                  Order For · P1
                </div>
                <div className="text-sm sm:text-base name-treatment truncate">
                  {activeSkin.name} · {activeSkin.demographic}
                </div>
              </div>
            </div>

            {onChangeFighter && (
              <button
                type="button"
                disabled={isFeasting}
                onClick={onChangeFighter}
                className="plaque-btn min-h-[44px] px-3 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change Who</span>
              </button>
            )}
          </div>

          {/* Single Dominant Order CTA */}
          <button
            type="button"
            disabled={isFeasting}
            onClick={handleBottomCta}
            className="plaque-btn-coral w-full min-h-[56px] px-6 rounded-2xl text-[#231714] font-display font-bold tracking-wide text-lg sm:text-xl hidden lg:flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait transition-transform duration-100"
          >
            <span className="min-w-0 truncate">{primaryActionLabel}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
          {!isMidRound && (
            <button
              type="button"
              disabled={isFeasting}
              onClick={onConfirm}
              className="plaque-btn min-h-[44px] px-4 rounded-xl text-xs font-display font-bold cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] hidden lg:block"
            >
              SKIP — keep last loadout, go to Where
            </button>
          )}
        </section>
      </div>

      {/* On a phone the order buttons ride above the conveyor */}
      <div
        className="order-3 lg:hidden sticky z-30 flex gap-2 rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] p-2 shadow-[inset_0_3px_0_#c0392b,0_-6px_20px_rgba(74,46,32,0.22)]"
        style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 0.5rem)' }}
      >
        <button
          type="button"
          disabled={isFeasting}
          onClick={handleBottomCta}
          className="plaque-btn-coral flex-1 min-h-[56px] px-4 rounded-xl text-[#231714] font-display font-bold tracking-wide text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait"
        >
          <span className="min-w-0 truncate">{primaryActionLabel}</span>
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
        {!isMidRound && (
          <button
            type="button"
            disabled={isFeasting}
            onClick={onConfirm}
            className="plaque-btn min-h-[56px] px-3 rounded-xl text-xs font-display font-bold cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0"
          >
            SKIP
          </button>
        )}
      </div>
    </div>
  );
};
