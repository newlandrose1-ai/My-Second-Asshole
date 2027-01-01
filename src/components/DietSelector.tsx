import React, { useEffect, useRef, useState } from 'react';
import { keyBelongsToDialog } from '../utils/useDialogFocus';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, ShuffleIcon, StoreIcon, UtensilsIcon } from 'lucide-react';
import type {
  Competitor,
  ComposedMealProfile,
  GameMode,
  MealCategory,
  MealComponent,
  MealSelection,
  PlayerSkinId
} from '../types/game';
import type { EffectiveGameplayStats } from '../utils/assEngine';
import { sounds, triggerHaptic } from '../utils/audio';
import { MEAL_DRINKS, MEAL_MAINS, MEAL_SIDES, getBuildName, getBuildScores, getPlayerSkin, hasBuildPart } from '../utils/gameData';
import { getDrinkToneMeta } from '../utils/pooColor';
import { isNgxActive } from '../utils/portrait';
import { CharacterPortraitCircle, RivalAvatar } from './GameIcons';
import { IsometricMealSpriteCanvas } from './IsometricMealSpriteCanvas';
import { RotatableSpecimenStage } from './RotatableSpecimenStage';

interface DietSelectorProps {
  gameMode: GameMode;
  playerSkinId: PlayerSkinId;
  mealSelection: MealSelection;
  mealProfile: ComposedMealProfile;
  onUpdateSelection: (next: MealSelection) => void;
  onConfirm: () => void;
  onChangeFighter?: () => void;
  onOpenInspect?: () => void;
  onBack: () => void;
  backLabel?: string;
  isMidRound?: boolean;
  nextOpponent?: Competitor;
  effectiveStats?: EffectiveGameplayStats;
  focusedCourse?: MealCategory;
  onFocusedCourseChange?: (course: MealCategory) => void;
  ngxVersion?: number;
}

const SCREEN_META = {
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
const PlaqueDivider = () => (
  <div className="flex items-center gap-2" aria-hidden="true">
    <span className="h-[2px] flex-1 bg-[#c9973f]" />
    <span className="block w-2 h-2 rotate-45 bg-[#c0392b] border border-[#6e1f14] shrink-0" />
    <span className="h-[2px] flex-1 bg-[#c9973f]" />
  </div>
);
interface MenuEffect {
  label: string;
  short: string;
  good: boolean;
  mag: number;
}

// Every stat this item changes, biggest change first.
function getMenuEffects(item: MealComponent): MenuEffect[] {
  const e = item.effects;
  const effects: MenuEffect[] = [];
  const add = (mult: number | undefined, name: string, lowerIsBetter = false) => {
    if (mult === undefined || mult === 1) return;
    const pct = Math.round((mult - 1) * 100);
    effects.push({
      label: `${mult >= 1 ? '▲ +' : '▼ '}${pct}% ${name}`,
      short: `${pct >= 0 ? '+' : ''}${pct}% ${name}`,
      good: lowerIsBetter ? mult < 1 : mult > 1,
      mag: Math.abs(mult - 1)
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
      label: `${e.slapRiskMod > 0 ? '▲ +' : '▼ '}${e.slapRiskMod}% slap risk`,
      short: `${e.slapRiskMod > 0 ? '+' : ''}${e.slapRiskMod}% risk`,
      good: e.slapRiskMod < 0,
      mag: Math.abs(e.slapRiskMod) / 100
    });
  }
  return effects.sort((a, b) => b.mag - a.mag);
}

function getPrimaryMenuReadout(item: MealComponent): string {
  const best = getMenuEffects(item).find((effect) => effect.good);
  return best
    ? best.short.replace(/ (\w)/, (_match, letter: string) => ` ${letter.toUpperCase()}`)
    : 'Balanced';
}

interface FeastState {
  biteStage: number;
  burstTick: number;
  foodStamp: string;
  drinkStamp: string;
  launchAfter: boolean;
}

interface SwipeGesture {
  active: boolean;
  courseKey: MealCategory | null;
  pointerId: number;
  startX: number;
  startY: number;
  axis: 'x' | 'y' | null;
}

export const DietSelector: React.FC<DietSelectorProps> = ({
  gameMode,
  playerSkinId,
  mealSelection,
  mealProfile,
  effectiveStats,
  onUpdateSelection,
  onConfirm,
  onChangeFighter,
  onOpenInspect,
  onBack,
  backLabel,
  isMidRound = false,
  nextOpponent,
  focusedCourse,
  onFocusedCourseChange,
  ngxVersion = 0
}) => {
  // Base items first, then NGX build parts, then the other NGX items.
  const ngxFilter = (items: MealComponent[]) => {
    const rank = (item: MealComponent) => (item.ngx ? (item.buildArchetype ? 1 : 2) : 0);
    return items
      .filter((item) => !item.ngx || isNgxActive())
      .slice()
      .sort((a, b) => rank(a) - rank(b));
  };
  const mains = ngxFilter(MEAL_MAINS);
  const drinks = ngxFilter(MEAL_DRINKS);
  const sides = ngxFilter(MEAL_SIDES);
  const [localCourse, setLocalCourse] = useState<MealCategory>(focusedCourse ?? 'side');
  const activeCourse = focusedCourse ?? localCourse;
  const setActiveCourse = (course: MealCategory) => {
    setLocalCourse(course);
    onFocusedCourseChange?.(course);
  };
  const [comboDevoured, setComboDevoured] = useState(isMidRound);
  const [selectBurstTick, setSelectBurstTick] = useState(0);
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
  const [isWideViewport, setIsWideViewport] = useState(() =>
    typeof window < 'u' ? window.innerWidth >= 768 : true
  );
  const [feastState, setFeastState] = useState<FeastState | null>(null);
  const eatTimersRef = useRef<number[]>([]);
  const panelRefs = useRef<Record<MealCategory, HTMLDivElement | null>>({
    side: null,
    main: null,
    drink: null
  });
  const swipeGestureRef = useRef<SwipeGesture>({
    active: false,
    courseKey: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    axis: null
  });
  const activeSkin = getPlayerSkin(playerSkinId);
  const drinkTone = getDrinkToneMeta(mealProfile.drink.id);
  useEffect(() => {
    if (typeof window > 'u' || !window.matchMedia) return;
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
  useEffect(() => () => clearEatTimers(), []);
  const mealCategories: { key: MealCategory; items: MealComponent[]; selectedId: string }[] = [
    {
      key: 'side',
      items: sides,
      selectedId: mealSelection.sideId
    },
    {
      key: 'main',
      items: mains,
      selectedId: mealSelection.mainId
    },
    {
      key: 'drink',
      items: drinks,
      selectedId: mealSelection.drinkId
    }
  ];
  const handleSelectItem = (item: MealComponent) => {
    clearEatTimers();
    setFeastState(null);
    setComboDevoured(isMidRound);
    setActiveCourse(item.category);
    sounds.playMealSelect(item.category, item.id);
    triggerHaptic([14]);
    setSelectBurstTick((t) => t + 1);
    if (item.category === 'main') {
      onUpdateSelection({
        ...mealSelection,
        mainId: item.id
      });
    } else if (item.category === 'drink') {
      onUpdateSelection({
        ...mealSelection,
        drinkId: item.id
      });
    } else {
      onUpdateSelection({
        ...mealSelection,
        sideId: item.id
      });
    }
  };
  const handleRandomizeCombo = () => {
    if (feastState) return;
    const buildPartsAllowed = hasBuildPart(mealSelection);
    const pickDifferent = (items: MealComponent[], currentId: string) => {
      const pool = items.filter((item) => item.id !== currentId && (buildPartsAllowed || !item.buildArchetype));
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
    setPanelSwipeDir({
      side: 'next',
      main: 'next',
      drink: 'next'
    });
    onUpdateSelection({
      sideId: nextSide.id,
      mainId: nextMain.id,
      drinkId: nextDrink.id
    });
  };
  const navigateMenuBy = (courseKey: MealCategory, delta: number) => {
    if (feastState) return;
    const cat = mealCategories.find((c) => c.key === courseKey);
    if (!cat || cat.items.length === 0) return;
    const nextIndex =
      (Math.max(
        0,
        cat.items.findIndex((i) => i.id === cat.selectedId)
      ) +
        delta +
        cat.items.length) %
      cat.items.length;
    setPanelSwipeDir((prev) => ({
      ...prev,
      [courseKey]: delta > 0 ? 'next' : 'prev'
    }));
    setPanelFlipTick((prev) => ({
      ...prev,
      [courseKey]: prev[courseKey] + 1
    }));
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
      setActiveCourse(courseKey);
    } else {
      setPanelSwipeDir((prev) => ({
        ...prev,
        [courseKey]: targetIndex > curIndex ? 'next' : 'prev'
      }));
      setPanelFlipTick((prev) => ({
        ...prev,
        [courseKey]: prev[courseKey] + 1
      }));
      handleSelectItem(cat.items[targetIndex]);
    }
  };
  const triggerComboFeast = (launchAfter: boolean) => {
    if (feastState) return;
    clearEatTimers();
    const crunchy =
      new Set(['corn_cup', 'chili_crisps', 'oat_seeds', 'chilli_crisp', 'grip_gummies']).has(
        mealProfile.side.id
      ) || mealProfile.main.id === 'rye_braid';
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
      if (keyBelongsToDialog(e)) return;
      const t = e.target as HTMLElement | null;
      if (
        !t ||
        (t.tagName !== 'BUTTON' &&
          t.tagName !== 'INPUT' &&
          t.tagName !== 'SELECT' &&
          t.tagName !== 'TEXTAREA' &&
          !t.isContentEditable)
      ) {
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          navigateMenuBy(activeCourse, -1);
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          navigateMenuBy(activeCourse, 1);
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
  const primaryActionLabel = isMidRound
    ? 'Save & Return to Shit'
    : feastState
      ? `Devouring Order (${feastState.biteStage}/4)...`
      : comboDevoured
        ? 'Go to Where'
        : 'Devour & Go to Where';
  const handleBottomCta = () => {
    if (!feastState) {
      if (isMidRound || comboDevoured) {
        onConfirm();
      } else {
        triggerComboFeast(true);
      }
    }
  };
  const comboCode = `#A${
    Math.max(
      0,
      sides.findIndex((i) => i.id === mealSelection.sideId)
    ) + 1
  }-B${
    Math.max(
      0,
      mains.findIndex((i) => i.id === mealSelection.mainId)
    ) + 1
  }-C${
    Math.max(
      0,
      drinks.findIndex((i) => i.id === mealSelection.drinkId)
    ) + 1
  }`;
  const resolvedBackLabel = backLabel || (isMidRound ? 'Shit' : 'Who');
  const buildBars = ((profile: EffectiveGameplayStats | ComposedMealProfile) => {
    const clampPct = (value: number) => Math.max(12, Math.min(100, Math.round(value)));
    const flowPct = clampPct(((profile.pushSpeedMult - 0.78) / 0.8) * 100);
    const gripPct = clampPct(((profile.tensileStrengthMult - 0.75) / 0.97) * 100);
    const bulkPct = clampPct(
      ((profile.bonusWeightMult * 0.7 + profile.girthScale * 0.3 - 0.88) / (1.6 - 0.88)) * 100
    );
    const controlPct = clampPct(
      ((profile.qualityGainMult * 0.44 +
        Math.min(1.5, profile.cooldownMult) * 0.28 +
        (2 - profile.tensionRiseMult) * 0.28 -
        profile.slapRiskMod * 0.008 -
        0.72) /
        0.7) *
        100
    );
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
  })(mealProfile);
  const renderFastFoodBoard = (courseKey: MealCategory) => {
    const cat = mealCategories.find((c) => c.key === courseKey);
    if (!cat) return null;
    const meta = SCREEN_META[courseKey];
    const activeIndex = Math.max(
      0,
      cat.items.findIndex((i) => i.id === cat.selectedId)
    );
    const selectedItem = cat.items[activeIndex] || cat.items[0];
    const isFocused = activeCourse === courseKey;
    const flipAnimClass =
      panelSwipeDir[courseKey] === 'next'
        ? 'animate-menu-flip-next'
        : panelSwipeDir[courseKey] === 'prev'
          ? 'animate-menu-flip-prev'
          : '';
    const offsetX = panelOffsetX[courseKey] || 0;
    const modelSize = isWideViewport ? 98 : 92;
    const onPanelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!(feastState || (e.target as HTMLElement)?.closest('button, [data-iso-spin="true"]'))) {
        setActiveCourse(courseKey);
        swipeGestureRef.current = {
          active: true,
          courseKey,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          axis: null
        };
      }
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
          } catch {}
        } else if (Math.abs(dy) > 10) {
          g.axis = 'y';
          g.active = false;
          return;
        }
      }
      if (g.axis === 'x') {
        const clamped = Math.max(-72, Math.min(72, dx));
        setPanelOffsetX((prev) => ({
          ...prev,
          [courseKey]: clamped
        }));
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
      setPanelOffsetX((prev) => ({
        ...prev,
        [courseKey]: 0
      }));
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
        onClick={() => setActiveCourse(courseKey)}
        className={`card-frame shrink-0 w-[88%] sm:w-[74%] md:w-auto snap-center overflow-hidden flex flex-col text-[#2b211c] ${isFocused ? 'card-frame-selected' : ''}`}
      >
        <div className="relative z-10 p-4 sm:p-[18px] flex flex-col gap-2.5 flex-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <span className="gold-seal w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-display font-extrabold leading-none tabular-nums shrink-0">
                  {meta.boardNum}
                </span>
                <span className="text-base name-treatment leading-none truncate">{meta.label}</span>
              </div>
              <span className="text-[10px] font-mono font-semibold text-[#5c4a40] tracking-wider truncate min-w-0 md:max-lg:hidden">
                {meta.stationName}
              </span>
            </div>
            <PlaqueDivider />
          </div>
          <div
            onPointerDown={onPanelPointerDown}
            onPointerMove={onPanelPointerMove}
            onPointerUp={finishSwipe}
            onPointerCancel={finishSwipe}
            className="@container card-frame-sm select-none touch-pan-y cursor-grab active:cursor-grabbing p-2.5"
          >
            <div
              key={`${courseKey}-${selectedItem.id}-${panelFlipTick[courseKey]}`}
              style={
                offsetX === 0
                  ? {
                      transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
                    }
                  : {
                      transform: `translate3d(${offsetX}px, 0, 0)`,
                      transition: 'none'
                    }
              }
              className={`flex items-center gap-2 flex-wrap justify-between @min-[330px]:flex-nowrap ${flipAnimClass}`}
            >
              <button
                type="button"
                disabled={!!feastState}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateMenuBy(courseKey, -1);
                }}
                aria-label={`Previous ${meta.label}`}
                className="w-11 h-12 rounded-lg bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-[#6e1f14] flex items-center justify-center cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 transition-colors shadow-[0_2px_0_rgba(74,46,32,0.22)]"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>
              <div
                data-iso-spin="true"
                className="relative shrink-0 rounded-lg flex items-center justify-center border border-[#c9973f] shadow-[inset_0_0_0_2px_#fffaf0,inset_0_0_0_3px_#c0392b] @max-[200px]:order-first @max-[200px]:mx-[calc((100%-98px)/2)]"
                style={{
                  width: modelSize,
                  height: modelSize - 10,
                  background: 'radial-gradient(circle at 50% 54%, #fffaf0 0%, #f7ecd2 58%, #f1e4ce 100%)',
                  filter: 'drop-shadow(0 6px 8px rgba(74, 46, 32, 0.28))'
                }}
              >
                <IsometricMealSpriteCanvas
                  itemId={selectedItem.id}
                  category={selectedItem.category}
                  size={modelSize}
                  interactive
                  showPedestal
                  spinSpeed={0.95}
                  selectBurstTick={selectBurstTick}
                />
              </div>
              {/* On a narrow board the words go under the picture, where they have room */}
              <div className="order-last w-full text-center @min-[330px]:order-none @min-[330px]:w-auto @min-[330px]:text-left min-w-0 @min-[330px]:flex-1 space-y-0.5">
                <div className="text-[10px] font-mono text-[#5c4a40] tabular-nums">
                  {'Item '}
                  {meta.codePrefix}
                  {activeIndex + 1}
                  {' · Selected'}
                </div>
                <h3 className="text-sm sm:text-[15px] name-treatment leading-tight line-clamp-2">
                  {selectedItem.name}
                </h3>
                <div className="text-[11px] font-mono font-bold @min-[330px]:truncate text-[#c0392b]">
                  {selectedItem.poopTraitLabel}
                </div>
                <div className="text-[10px] leading-snug text-[#5c4a40] line-clamp-2">
                  {selectedItem.specialTrait}
                </div>
                {selectedItem.ngx && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {selectedItem.buildArchetype ? (
                      <span className="build-chip px-1.5 py-0.5 rounded bg-[#f6e59d] text-[#231714] text-[9px] font-mono font-black">
                        {'◆ BUILD '}
                        {selectedItem.buildArchetype.toUpperCase()}
                      </span>
                    ) : (
                      <span className="ngx-food-chip px-1.5 py-0.5 rounded bg-[#c0392b] text-[#fffaf0] text-[9px] font-mono font-black">
                        ◆ NGX
                      </span>
                    )}
                    {(function (e) {
                      return getMenuEffects(e);
                    })(selectedItem).map((e) => (
                      <span
                        key={e.label}
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold tabular-nums ${e.good ? 'bg-[#fffaf0] border-[#256f49] text-[#1d5c3a]' : 'bg-[#fffaf0] border-[#c0392b] text-[#a93226]'}`}
                      >
                        {e.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={!!feastState}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateMenuBy(courseKey, 1);
                }}
                aria-label={`Next ${meta.label}`}
                className="w-11 h-12 rounded-lg bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-[#6e1f14] flex items-center justify-center cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 transition-colors shadow-[0_2px_0_rgba(74,46,32,0.22)]"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            {cat.items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const tone = item.category === 'drink' ? getDrinkToneMeta(item.id) : null;
              const l = !!item.buildArchetype && !cat.items[idx - 1]?.buildArchetype;
              return (
                <React.Fragment key={item.id}>
                  {l && (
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
                    disabled={!!feastState}
                    aria-pressed={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      jumpToMenuIndex(courseKey, idx);
                    }}
                    className={`menu-row w-full min-h-[44px] px-2.5 py-1.5 rounded-[10px] border-2 text-left flex items-center justify-between gap-2 transition-[transform,background-color,border-color] duration-150 [content-visibility:auto] [contain-intrinsic-size:auto_44px] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] disabled:opacity-60 ${item.buildArchetype ? 'build-food-row' : ''} ${isSelected ? 'bg-[#fffaf0] border-[#c9973f] text-[#2b211c] -translate-y-px shadow-[inset_6px_0_0_#c0392b,inset_0_0_0_1px_#c0392b,0_4px_0_rgba(74,46,32,0.22)]' : 'bg-[#fffaf0]/70 hover:bg-[#fffaf0] border-[#d8c39a] text-[#2b211c] shadow-[0_2px_0_rgba(74,46,32,0.14)]'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${isSelected ? 'gold-seal rounded-full' : 'rounded-md bg-[#f7ecd2] border border-[#c9973f] text-[#6e1f14]'}`}
                      >
                        {isSelected ? (
                          <CheckIcon className="w-3.5 h-3.5 stroke-[3]" />
                        ) : (
                          `${meta.codePrefix}${idx + 1}`
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {tone && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                              style={{
                                backgroundColor: tone.swatchHex
                              }}
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-xs font-display font-bold leading-tight truncate text-[#2b211c]">
                            {item.shortName}
                          </span>
                          {item.buildArchetype && (
                            <span className="build-chip px-1 py-px rounded bg-[#f6e59d] text-[#231714] text-[8px] font-mono font-black shrink-0">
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
                          {(() => {
                            const effects = getMenuEffects(item);
                            const upside = effects.find((effect) => effect.good);
                            const downside = effects.find((effect) => !effect.good);
                            return [upside?.short, downside?.short].filter(Boolean).join(' · ') || 'Balanced';
                          })()}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10.5px] font-mono font-bold whitespace-nowrap shrink-0 tabular-nums ${isSelected ? 'text-[#c0392b]' : 'text-[#6e1f14]'}`}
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
  const isFeasting = !!feastState;
  const feastShakeClass = isFeasting
    ? feastState.biteStage % 2 == 1
      ? 'animate-chomp-shake-a'
      : 'animate-chomp-shake-b'
    : '';
  const trayModelSize = isWideViewport ? 86 : 72;
  return (
    <div className="max-w-5xl lg:max-w-7xl mx-auto w-full flex flex-col gap-3.5 sm:gap-4">
      <header className="order-0 card-frame overflow-hidden">
        <div className="fastfood-awning-strip h-2.5 w-full" aria-hidden="true" />
        <div className="bg-[#c0392b] px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[inset_0_-3px_0_#c9973f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 rounded-xl bg-[#fffaf0] hover:bg-[#f6e59d] border-2 border-[#c9973f] text-xs font-bold text-[#6e1f14] inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0 whitespace-nowrap transition-colors shadow-[0_3px_0_rgba(74,46,32,0.35)]"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>{resolvedBackLabel}</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <StoreIcon className="hidden sm:block w-4 h-4 text-[#f6e59d] shrink-0" />
                <h2 className="text-[clamp(13px,4.1vw,18px)] sm:text-2xl name-treatment text-[#fffaf0] leading-none sm:truncate">
                  Eat — Fast Food Menu
                </h2>
              </div>
              <p className="text-[11px] font-mono text-[#fffaf0]/85 max-sm:leading-tight sm:truncate mt-1 sm:mt-0.5 tabular-nums">
                {'Combo '}
                {comboCode}
                <span className="hidden sm:inline"> · Drinks shift poo colour tone</span>
                {' · Pick 3 courses'}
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
              <ShuffleIcon className="w-3.5 h-3.5" />
              <span>Random Combo</span>
            </button>
          </div>
        </div>
      </header>
      <section aria-label="Fast food menu boards" className="order-2 md:order-1 space-y-2">
        <div className="grid grid-cols-3 gap-1.5 md:hidden">
          {(['side', 'main', 'drink'] as const).map((courseKey) => {
            const meta = SCREEN_META[courseKey];
            const isFocus = activeCourse === courseKey;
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
                  setActiveCourse(courseKey);
                  panelRefs.current[courseKey]?.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest'
                  });
                }}
                className={`min-h-[44px] px-2 py-1.5 rounded-[10px] border-2 text-left transition-[transform,background-color,border-color] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] ${isFocus ? 'bg-[#fffaf0] border-[#c9973f] text-[#2b211c] shadow-[inset_0_-5px_0_#c0392b,0_3px_0_rgba(74,46,32,0.22)]' : 'bg-[#f7ecd2] border-[#d8c39a] text-[#5c4a40] shadow-[0_2px_0_rgba(74,46,32,0.14)]'}`}
              >
                <div className="text-[10px] font-mono font-bold opacity-75">
                  {meta.boardNum}
                  {'. '}
                  {meta.label}
                </div>
                <div className="text-[11px] font-display font-bold truncate">{pickedItem.shortName}</div>
              </button>
            );
          })}
        </div>
        <div className="flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-3 md:gap-3.5 md:overflow-visible">
          {renderFastFoodBoard('side')}
          {renderFastFoodBoard('main')}
          {renderFastFoodBoard('drink')}
        </div>
      </section>
      <div className="order-1 md:order-2 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <section className="lg:col-span-5 card-frame p-4 sm:p-5 flex flex-col justify-between gap-2.5 text-[#2b211c]">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#a93226] max-sm:leading-tight sm:truncate">
                {'Live Poo Preview · '}
                {mealProfile.bestFor}
              </div>
              <h3 className="text-base name-treatment leading-tight truncate">{mealProfile.rpgArchetype}</h3>
              <div className="build-chip inline-flex max-w-full truncate mt-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-black tracking-wider">
                {hasBuildPart(mealSelection)
                  ? `BUILD: ${getBuildName(mealSelection)}`
                  : mealProfile.rpgArchetype}
              </div>
              {(() => {
                const scores = getBuildScores(mealSelection);
                const buildRows: [string, number][] = [
                  ['POWER', scores.powerhouse],
                  ['VENT', scores.vent],
                  ['GRIP', scores.grip]
                ];
                const stats = effectiveStats ?? mealProfile;
                const warnings = [
                  stats.tensileStrengthMult < 0.8 || stats.tensionRiseMult > 1.35 ? '⚠ SNAP RISK HIGH' : null,
                  stats.slapRiskMod >= 15 ? '⚠ SLAP MAGNET' : null,
                  stats.cooldownMult < 0.85 ? '⚠ SLOW RELIEF' : null
                ].filter(Boolean);
                return (
                  <div className="mt-1.5 space-y-1 w-52 max-w-full">
                    {buildRows.map(([label, value]) => (
                      <div
                        key={label}
                        className="flex items-center gap-1.5 text-[9px] font-mono font-black text-[#5c4a40]"
                      >
                        <span className="w-9">{label}</span>
                        <span className="flex-1 h-1.5 rounded bg-[#eadfc6] border border-[#d8c39a] overflow-hidden">
                          <span
                            className="block h-full w-full origin-left"
                            style={{
                              transform: `scaleX(${Math.max(0, Math.min(100, value * 55)) / 100})`,
                              background: 'linear-gradient(90deg, #c9973f 0%, #c0392b 100%)'
                            }}
                          />
                        </span>
                        <span className="w-10 text-right tabular-nums text-[#6e1f14]">
                          {value >= 0 ? '+' : ''}
                          {value.toFixed(2)}
                        </span>
                      </div>
                    ))}
                    {warnings.map((warning) => (
                      <div key={warning} className="text-[9px] font-mono font-black text-[#a93226]">
                        {warning}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
            <span className="gold-seal text-[11px] font-mono font-bold rounded-full px-2 py-0.5 shrink-0 whitespace-nowrap">
              {drinkTone.label}
            </span>
          </div>
          <PlaqueDivider />
          <div className="card-frame-sm relative z-10 overflow-hidden h-[220px] sm:h-[245px] p-1">
            <RotatableSpecimenStage
              mealProfile={mealProfile}
              playerSkinId={playerSkinId}
              variant="compact"
              active
              onOpenFullscreen={onOpenInspect}
              className="w-full h-full"
            />
          </div>
          <div className="relative z-10 rounded-[10px] bg-[#fffaf0] border-2 border-[#c9973f] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] font-mono text-[#2b211c]">
            <div className="flex items-center gap-1.5 min-w-0 text-[#2b211c]">
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                style={{
                  backgroundColor: mealProfile.main.specimenColors[1]
                }}
                title={`Main Base: ${mealProfile.main.shortName}`}
              />
              <span className="truncate">{mealProfile.main.shortName}</span>
              <span className="opacity-50">+</span>
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#6e1f14]/60 shrink-0"
                style={{
                  backgroundColor: drinkTone.swatchHex
                }}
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
                    style={{
                      transform: `scaleX(${bar.pct / 100})`,
                      background: 'linear-gradient(90deg, #c9973f 0%, #c0392b 100%)'
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className={`order-ticket-paper rounded-2xl overflow-hidden flex flex-col ${feastShakeClass}`}>
            <div className="bg-[#c0392b] text-[#fffaf0] px-3.5 py-2 flex items-center justify-between gap-2 shadow-[inset_0_-3px_0_#c9973f]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-mono font-bold text-[#f6e59d] tabular-nums">{comboCode}</span>
                <span className="text-[13px] max-sm:leading-tight sm:text-sm name-treatment text-[#fffaf0] sm:truncate">
                  {isFeasting
                    ? `Devouring Order · ${feastState.biteStage}/4`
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
                      className={`w-2.5 h-2.5 rounded-full border border-[#fffaf0]/70 transition-[transform,background-color] ${feastState.biteStage >= pip ? 'bg-[#f6e59d] scale-115' : 'bg-[#fffaf0]/25'}`}
                    />
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerComboFeast(false)}
                  className="min-h-[44px] px-2.5 py-1 rounded-lg bg-[#f6e59d] hover:bg-[#fff3c4] border-2 border-[#6e1f14] text-[#6e1f14] text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-95 transition-[transform,background-color] whitespace-nowrap shadow-[0_3px_0_rgba(74,46,32,0.4)]"
                >
                  <UtensilsIcon className="w-3.5 h-3.5" />
                  <span>{comboDevoured ? 'Eat Again' : 'Test Bite'}</span>
                </button>
              )}
            </div>
            <div className="order-ticket-perf h-2 w-full bg-[#c0392b]" aria-hidden="true" />
            <div className="p-3 sm:p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {[
                  {
                    label: 'Starter',
                    item: mealProfile.side,
                    isDrink: false
                  },
                  {
                    label: 'Main',
                    item: mealProfile.main,
                    isDrink: false
                  },
                  {
                    label: 'Drink',
                    item: mealProfile.drink,
                    isDrink: true
                  }
                ].map(({ label, item, isDrink }) => (
                  <button
                    key={item.category}
                    type="button"
                    disabled={isFeasting}
                    onClick={() => {
                      setActiveCourse(item.category);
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
                        showPedestal
                        spinSpeed={isFeasting ? 2 : 0.85}
                        biteStage={isFeasting ? feastState.biteStage : 0}
                        biteBurstTick={isFeasting ? feastState.burstTick : 0}
                        selectBurstTick={selectBurstTick}
                        eatingLabel={
                          isFeasting ? (isDrink ? feastState.drinkStamp : feastState.foodStamp) : undefined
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
              <div className="border-t border-dashed border-[#bfa888] pt-2.5 space-y-1 text-[11.5px] font-mono text-[#4a3a30]">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {'1. '}
                    {mealProfile.side.name}
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {getPrimaryMenuReadout(mealProfile.side)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {'2. '}
                    {mealProfile.main.name}
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">
                    {getPrimaryMenuReadout(mealProfile.main)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#2b211c]/45 shrink-0"
                      style={{
                        backgroundColor: drinkTone.swatchHex
                      }}
                    />
                    <span className="truncate">
                      {'3. '}
                      {mealProfile.drink.name}
                    </span>
                  </span>
                  <span className="font-bold text-[#2b211c] shrink-0">{drinkTone.label}</span>
                </div>
              </div>
            </div>
          </div>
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
                <div className="text-sm max-sm:leading-tight sm:text-base name-treatment sm:truncate">
                  {activeSkin.name}
                  <span className="hidden sm:inline">
                    {' · '}
                    {activeSkin.demographic}
                  </span>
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
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                <span>Change Who</span>
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={isFeasting}
            onClick={handleBottomCta}
            className="plaque-btn-coral w-full min-h-[56px] px-6 rounded-2xl text-[#231714] font-display font-bold tracking-wide text-lg sm:text-xl hidden lg:flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait transition-transform duration-100"
          >
            <span className="min-w-0 truncate">{primaryActionLabel}</span>
            <ArrowRightIcon className="w-5 h-5" />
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
      <div
        className="order-3 lg:hidden sticky z-30 flex gap-2 rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] p-2 shadow-[inset_0_3px_0_#c0392b,0_-6px_20px_rgba(74,46,32,0.22)]"
        style={{
          bottom: 'calc(4rem + env(safe-area-inset-bottom) + 0.5rem)'
        }}
      >
        <button
          type="button"
          disabled={isFeasting}
          onClick={handleBottomCta}
          className="plaque-btn-coral flex-1 min-w-0 min-h-[56px] px-2 min-[360px]:px-4 rounded-xl text-[#231714] font-display font-bold tracking-wide text-sm min-[360px]:text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait"
        >
          <span className="min-w-0 truncate">{primaryActionLabel}</span>
          <ArrowRightIcon className="w-5 h-5 shrink-0" />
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
