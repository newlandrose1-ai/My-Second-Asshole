import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Lock } from 'lucide-react';
import { ComposedMealProfile, PlayerSkin, PlayerSkinId } from '../types/game';
import { PLAYER_SKINS, ROSTER_CARD_ART, getPlayerSkin } from '../utils/gameData';
import { getAssProfile } from '../utils/assEngine';
import { sounds, triggerHaptic } from '../utils/audio';
import { loadBrendaRevealed, NGX_PASS_URL, saveBrendaRevealed } from '../utils/ngx';
import { CharacterPortraitCircle } from './GameIcons';

interface CharacterSelectListProps {
  playerSkinId: PlayerSkinId;
  onSelectPlayerSkin: (skinId: PlayerSkinId) => void;
  mealProfile?: ComposedMealProfile;
  /** When provided, renders as the full-screen arcade roster page with header, flow steps, and Lock-In CTA */
  onConfirm?: () => void;
  onBack?: () => void;
  confirmLabel?: string;
  /** Where Back goes, in one word */
  backLabel?: string;
  ngxOwned?: boolean;
  ngxActive?: boolean;
}

// Each bar runs from the worst fighter to the best, so the differences actually show
const STAT_BARS = (
  [
    { label: 'Speed', key: 'pushSpeedMult', color: 'bg-[#c9973f]' },
    { label: 'Grip', key: 'tensileStrengthMult', color: 'bg-[#6fae9c]' },
    { label: 'Power', key: 'bonusWeightMult', color: 'bg-[#c0392b]' },
    { label: 'Gas', key: 'fartVentMult', color: 'bg-[#d98a5f]' }
  ] as const
).map((bar) => {
  const values = PLAYER_SKINS.map((skin) => getAssProfile(skin.id).gameplay[bar.key]);
  return { ...bar, min: Math.min(...values), max: Math.max(...values) };
});

function fighterStatBars(skinId: PlayerSkinId) {
  const gp = getAssProfile(skinId).gameplay;
  return STAT_BARS.map(({ label, key, color, min, max }) => {
    const share = max > min ? (gp[key] - min) / (max - min) : 0.5;
    return { label, color, pct: Math.round((6 + share * 94) * 10) / 10, val: `${gp[key].toFixed(2)}x` };
  });
}

// Warm the big card up when a finger or cursor lands on a tile
const warmedCards = new Set<string>();
const warmCard = (skinId: PlayerSkinId) => {
  const src = ROSTER_CARD_ART[skinId];
  if (!src || warmedCards.has(src)) return;
  warmedCards.add(src);
  new Image().src = src;
};

interface RosterCardProps {
  skinId: PlayerSkinId;
  alt: string;
  className: string;
  imgClassName?: string;
  eager?: boolean;
}

/** The painted roster card. Falls back to the drawn portrait if the image won't load. */
const RosterCard: React.FC<RosterCardProps> = ({ skinId, alt, className, imgClassName = '', eager = false }) => {
  const src = ROSTER_CARD_ART[skinId];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  return (
    <div className={className}>
      {!src || failedSrc === src ? (
        <CharacterPortraitCircle skinId={skinId} className="w-full h-full border-0" />
      ) : (
        <img
          src={src}
          alt={alt}
          width={512}
          height={512}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : 'low'}
          decoding="async"
          draggable={false}
          onError={() => setFailedSrc(src)}
          className={`w-full h-full object-cover object-top ${imgClassName}`}
        />
      )}
    </div>
  );
};

const gridColumns = () => (window.innerWidth >= 1024 ? 7 : 4);

export const CharacterSelectList: React.FC<CharacterSelectListProps> = ({
  playerSkinId,
  onSelectPlayerSkin,
  onConfirm,
  onBack,
  confirmLabel = 'LOCK IN & OPEN EAT MENU',
  backLabel = 'Door',
  ngxOwned = false,
  ngxActive = false
}) => {
  const isStandalonePage = Boolean(onConfirm);
  const activeSkin = getPlayerSkin(playerSkinId);
  const activeAss = getAssProfile(activeSkin.id);
  const activeIndex = Math.max(
    0,
    PLAYER_SKINS.findIndex((s) => s.id === playerSkinId)
  );
  const statBars = fighterStatBars(activeSkin.id);

  // Arrow keys move a cursor around the grid. Enter or Space picks.
  const [cursorIndex, setCursorIndex] = useState<number>(activeIndex);
  const [usingKeyboard, setUsingKeyboard] = useState<boolean>(false);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const keyPickedAtRef = useRef<number>(0);
  const lastTapRef = useRef<{ id: PlayerSkinId; at: number } | null>(null);

  useEffect(() => setCursorIndex(activeIndex), [activeIndex]);

  // ---- NGX: Nurse Brenda ----
  const isLocked = (skin: PlayerSkin) => Boolean(skin.ngx) && !ngxActive;
  const [revealed, setRevealed] = useState<boolean>(loadBrendaRevealed);
  const [flipping, setFlipping] = useState<boolean>(false);
  const [showRevealBanner, setShowRevealBanner] = useState<boolean>(false);
  const secretTileRef = useRef<HTMLButtonElement | null>(null);

  // First time she scrolls into view with NGX on: glove snap, flip, banner. Once only.
  useEffect(() => {
    const tile = secretTileRef.current;
    if (!ngxActive || revealed || !tile) return;
    let flipTimer: number | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.4)) return;
        observer.disconnect();
        setFlipping(true);
        setShowRevealBanner(true);
        sounds.playGloveSnap();
        triggerHaptic([30, 40, 60]);
        saveBrendaRevealed();
        flipTimer = window.setTimeout(() => {
          setRevealed(true);
          setFlipping(false);
        }, 350);
      },
      { threshold: [0.4] }
    );
    observer.observe(tile);
    return () => {
      observer.disconnect();
      window.clearTimeout(flipTimer);
    };
  }, [ngxActive, revealed]);
  useEffect(() => {
    if (!showRevealBanner) return;
    const timerId = window.setTimeout(() => setShowRevealBanner(false), 4000);
    return () => window.clearTimeout(timerId);
  }, [showRevealBanner]);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const tapLocked = () => {
    lastTapRef.current = null;
    sounds.playClick();
    triggerHaptic([10, 30, 10]);
    setToast(
      ngxOwned
        ? '◆ NGX is OFF — turn it on at the Door'
        : '◆ Secret fighter — in the $5 NGX Pass on Portrait'
    );
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
    if (!ngxOwned) window.open(NGX_PASS_URL, '_blank', 'noopener');
  };

  const lockIn = () => {
    if (!onConfirm) return;
    sounds.playStepUnlock();
    triggerHaptic([24, 18, 35]);
    onConfirm();
  };

  const pick = (skinId: PlayerSkinId) => {
    onSelectPlayerSkin(skinId);
    sounds.playSquish();
    triggerHaptic([16]);
  };

  const handleSelectTile = (skinId: PlayerSkinId, idx: number) => {
    // The keyboard handler already dealt with this one
    if (Date.now() - keyPickedAtRef.current < 120) return;
    setCursorIndex(idx);
    if (isLocked(getPlayerSkin(skinId))) {
      tapLocked();
      return;
    }

    // Double-tap your fighter to lock in
    const now = Date.now();
    const last = lastTapRef.current;
    if (onConfirm && playerSkinId === skinId && last && last.id === skinId && now - last.at < 400) {
      lastTapRef.current = null;
      lockIn();
      return;
    }
    lastTapRef.current = { id: skinId, at: now };
    pick(skinId);
  };

  // Keyboard arcade navigation
  useEffect(() => {
    if (!isStandalonePage) return;
    const lastIndex = PLAYER_SKINS.length - 1;

    const moveTo = (index: number) => {
      const next = Math.max(0, Math.min(lastIndex, index));
      setCursorIndex(next);
      setUsingKeyboard(true);
      warmCard(PLAYER_SKINS[next].id);
      tileRefs.current[next]?.focus();
      triggerHaptic([12]);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable)) return;
      // A pop-up is open on top of the roster
      if (document.querySelector('[role="dialog"]')) return;
      const step = gridColumns();

      if (e.code === 'ArrowRight') {
        e.preventDefault();
        moveTo(cursorIndex + 1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        moveTo(cursorIndex - 1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        // On a phone Brenda sits alone, centred under the last row
        const overBrenda = step === 4 && (cursorIndex === lastIndex - 3 || cursorIndex === lastIndex - 2);
        moveTo(cursorIndex + step <= lastIndex ? cursorIndex + step : overBrenda ? lastIndex : cursorIndex);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        if (step === 4 && cursorIndex === lastIndex) moveTo(lastIndex - 3);
        else moveTo(cursorIndex - step >= 0 ? cursorIndex - step : cursorIndex);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        const button = target?.closest?.('button');
        if (button && !button.hasAttribute('data-roster-tile')) return;
        e.preventDefault();
        keyPickedAtRef.current = Date.now();
        const skinId = PLAYER_SKINS[cursorIndex].id;
        if (isLocked(PLAYER_SKINS[cursorIndex])) tapLocked();
        else if (e.code === 'Enter' && skinId === playerSkinId) lockIn();
        else pick(skinId);
      } else if (e.code === 'Escape' && onBack) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cursorIndex, playerSkinId, isStandalonePage, ngxOwned, ngxActive, onBack, onConfirm, onSelectPlayerSkin]);

  return (
    <div
      role="radiogroup"
      aria-label="Pick your challenger roster"
      className={`roster-panel card-frame relative overflow-hidden ${
        isStandalonePage ? 'max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-3 sm:space-y-4' : 'p-4 sm:p-5 space-y-3'
      }`}
    >
      {/* Faint diamond wallpaper */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='84' height='84' viewBox='0 0 84 84'%3E%3Cpolygon points='42,6 78,42 42,78 6,42' fill='none' stroke='%23c9973f' stroke-opacity='0.16' stroke-width='2'/%3E%3C/svg%3E")`,
          backgroundSize: '84px 84px'
        }}
      />

      {/* 1. Header + step flow */}
      <div className="relative z-10 text-center">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={`Back to ${backLabel}`}
            className="plaque-btn absolute left-0 top-1/2 -translate-y-1/2 min-h-[44px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
        )}
        <h1
          className="name-treatment font-black leading-none text-[clamp(1.45rem,7vw,3.4rem)] px-16 sm:px-0"
          style={{ textShadow: '0 3px 0 #f6e59d, 0 5px 0 rgba(74,46,32,0.22)' }}
        >
          Pick Your Challenger
        </h1>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border-2 border-[#c9973f] bg-[#fffaf0] px-2.5 sm:px-4 py-1.5 text-[10px] sm:text-xs font-mono font-bold text-[#4a3a31]">
        <span className="uppercase whitespace-nowrap tabular-nums">
          Step 1 of 4 ·{' '}
          {ngxActive
            ? `${PLAYER_SKINS.length} Fighters Ready`
            : `${PLAYER_SKINS.filter((skin) => !skin.ngx).length} Fighters + 1 Secret`}
        </span>
        <span className="flex items-center gap-1.5 sm:gap-3 uppercase whitespace-nowrap">
          <span className="rounded-md bg-[#c0392b] border border-[#6e1f14] text-white px-2 py-0.5 shadow-[0_2px_0_#6e1f14]">
            1. Who
          </span>
          <span className="hidden min-[430px]:inline">2. Eat</span>
          <span className="hidden min-[430px]:inline">3. Where</span>
          <span className="hidden min-[430px]:inline">4. Shit</span>
        </span>
      </div>

      {/* 2. Player 1's card and numbers */}
      <div className="who-hero relative z-10 grid grid-cols-[minmax(0,36%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,38%)_minmax(0,1fr)] gap-2 sm:gap-4 items-stretch">
        <div
          key={`card-${activeSkin.id}`}
          className={`who-p1 roster-p1-swap card-frame card-frame-selected relative px-2 pt-6 pb-3 sm:px-3.5 sm:pb-3.5 text-center min-w-0 ${
            activeSkin.secret ? 'midwife-p1-card' : ''
          }`}
        >
          {['top-1/2 -left-[7px] -translate-y-1/2', 'top-1/2 -right-[7px] -translate-y-1/2', '-bottom-[7px] left-1/2 -translate-x-1/2'].map(
            (spot) => (
              <span
                key={spot}
                aria-hidden="true"
                className={`who-hero-diamond absolute ${spot} z-20 w-3 h-3 rotate-45 bg-[#c9973f] border-[1.5px] border-[#6e1f14]`}
              />
            )
          )}
          <span className="who-player-tab absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#c0392b] border-2 border-[#6e1f14] px-3 py-0.5 text-[10px] sm:text-xs font-mono font-black uppercase text-white shadow-[0_2px_0_#6e1f14]">
            Player 1
          </span>
          <span className="who-p1-tab absolute top-3.5 left-3.5 z-10 rounded-md bg-[#e8d5ae] border-2 border-[#c9973f] px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono font-black tabular-nums text-[#6e1f14] shadow-[0_2px_0_rgba(74,46,32,0.22)]">
            {String(activeIndex + 1).padStart(2, '0')}
          </span>
          <span className="who-p1-seal gold-seal absolute top-3.5 right-3.5 z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center">
            <Check className="w-3.5 h-3.5 stroke-[3.5]" />
          </span>
          <RosterCard
            skinId={activeSkin.id}
            alt={`${activeSkin.name} roster card`}
            eager
            className="mx-auto w-full max-w-[200px] aspect-square rounded-lg border-[3px] border-[#c9973f] ring-2 ring-[#c0392b] bg-[#f7ecd2] overflow-hidden"
          />
          <h2 className="who-p1-name name-treatment mt-2 font-black leading-tight break-words text-[clamp(1rem,4.5vw,1.7rem)]">
            {activeSkin.name}
          </h2>
          <p className="text-[10px] sm:text-xs font-mono font-semibold text-[#5f4a3d] truncate">
            {activeSkin.demographic}
          </p>
          <p className="mt-1 text-[9px] sm:text-[11px] font-mono font-black uppercase tracking-wide text-[#c0392b] truncate">
            {activeAss.gameplay.playstyleTitle}
          </p>
          {activeSkin.secret && (
            <p className="gold-seal mt-1.5 inline-block rounded-md px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-black uppercase tracking-wide text-[#6e1f14]">
              ◆ Skin Only — Big Pete Stats
            </p>
          )}
        </div>

        <div className="who-stats plaque-panel relative rounded-xl px-2.5 sm:px-4 py-3 flex flex-col min-w-0">
          <div key={`bio-${activeSkin.id}`} className="roster-p1-swap">
            <p className="text-[11px] sm:text-sm text-[#4a3a31] leading-snug break-words">{activeSkin.bio}</p>
            <p className="mt-2 pt-2 border-t border-[#d8c8af] text-[10px] sm:text-xs font-mono font-semibold text-[#2b211c]">
              {activeAss.gameplay.playstyleSummary}
            </p>
          </div>

          {/* 4 arcade stat bars */}
          <div className="mt-auto pt-3 space-y-1.5 sm:space-y-2">
            {statBars.map((bar) => (
              <div
                key={bar.label}
                role="img"
                aria-label={`${bar.label} ${bar.val}`}
                className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tabular-nums"
              >
                <span className="w-8 sm:w-14 shrink-0 font-bold text-[#4a3a31]">{bar.label}</span>
                <span
                  aria-hidden="true"
                  className="relative flex-1 h-2.5 sm:h-3.5 rounded-[3px] border border-[#b5a085]/60 bg-[#e6d9c3] overflow-hidden"
                >
                  <span
                    className={`absolute inset-0 origin-left rounded-[2px] transition-transform duration-300 ease-out ${bar.color}`}
                    style={{ transform: `scaleX(${bar.pct / 100})` }}
                  />
                  {Array.from({ length: 9 }, (_, notch) => (
                    <span
                      key={notch}
                      className="absolute inset-y-0 w-[2px] bg-[#fffaf0]/70"
                      style={{ left: `${(notch + 1) * 10}%` }}
                    />
                  ))}
                </span>
                <span className="w-8 sm:w-10 shrink-0 text-right font-black text-[#2b211c]">{bar.val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showRevealBanner && (
        <button
          type="button"
          onClick={() => setShowRevealBanner(false)}
          aria-label="Dismiss reveal banner"
          className="midwife-reveal-banner z-10 w-full min-h-[44px] rounded-2xl border-2 border-[#c9973f] px-4 py-2.5 text-center font-display font-black text-[#6e1f14] animate-panel-pop cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
        >
          ◆ SECRET FIGHTER REVEALED — NURSE BRENDA
        </button>
      )}

      {/* 3. The roster */}
      <div className="relative z-10 grid grid-cols-4 lg:grid-cols-7 gap-1.5 sm:gap-2.5">
        {PLAYER_SKINS.map((skin, idx) => {
          const isSelected = playerSkinId === skin.id;
          const hasCursor = usingKeyboard && cursorIndex === idx;
          const locked = isLocked(skin);
          const hidden = Boolean(skin.secret) && (!ngxActive || (!revealed && !flipping));

          return (
            <button
              key={skin.id}
              ref={(el) => {
                tileRefs.current[idx] = el;
                if (skin.secret) secretTileRef.current = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={hidden ? 'Secret NGX fighter, locked' : skin.name}
              data-roster-tile=""
              onClick={() => handleSelectTile(skin.id, idx)}
              onMouseEnter={() => warmCard(skin.id)}
              onTouchStart={() => warmCard(skin.id)}
              onFocus={() => setCursorIndex(idx)}
              className={`who-tile roster-tile card-frame-sm group relative px-1.5 pt-4 pb-1.5 text-center transition-[transform,opacity] duration-150 [content-visibility:auto] [contain-intrinsic-size:auto_104px] sm:[contain-intrinsic-size:auto_136px] cursor-pointer active:scale-[0.96] flex flex-col items-center gap-1 min-h-[104px] sm:min-h-[136px] focus-visible:outline-none ${
                skin.secret
                  ? 'midwife-secret-tile col-span-2 col-start-2 lg:col-span-1 lg:col-start-auto'
                  : ''
              } ${
                isSelected ? 'who-tile-selected -translate-y-1 z-10' : 'hover:-translate-y-0.5'
              } ${hasCursor ? 'roster-cursor' : ''}`}
            >
              <span className="absolute top-1.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7665] leading-none tabular-nums z-20">
                {String(idx + 1).padStart(2, '0')}
              </span>
              {locked && (
                <span className="ngx-badge absolute top-1 right-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2b211c] text-[#f6e59d] text-[8.5px] font-mono font-black z-20">
                  <Lock className="w-2.5 h-2.5" />◆ NGX
                </span>
              )}
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="gold-seal absolute top-1 right-1 w-4.5 h-4.5 rounded-full flex items-center justify-center z-20"
                >
                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                </span>
              )}

              <RosterCard
                skinId={skin.id}
                alt=""
                className={`w-full aspect-square rounded-lg border-2 overflow-hidden transition-transform duration-100 ${
                  isSelected
                    ? 'scale-[1.03] border-[#c9973f] ring-1 ring-[#c0392b]'
                    : 'border-[#c9973f]/60 group-hover:scale-[1.03]'
                }`}
                imgClassName={`scale-[1.18] origin-top ${
                  hidden ? 'brightness-0 contrast-200 opacity-90' : skin.secret && flipping ? 'midwife-reveal-flip' : ''
                }`}
              />

              {/* Fighter name plate */}
              <div className="w-full min-w-0 mt-0.5 rounded-b-[6px] border-t-2 border-[#c9973f]/70 bg-[#f7ecd2] px-0.5 py-1">
                <div className="name-treatment text-[10px] sm:text-[12.5px] leading-tight line-clamp-2 break-words">
                  {hidden ? '???' : skin.name}
                </div>
                <div
                  className={`text-[8.5px] sm:text-[9.5px] font-mono font-semibold leading-tight line-clamp-2 break-words ${
                    skin.secret ? 'text-[#c0392b]' : 'text-[#5f4a3d]'
                  }`}
                >
                  {hidden ? '◆ NGX Secret' : skin.demographic}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {!ngxActive && (
        <button
          type="button"
          onClick={tapLocked}
          className="relative z-10 w-full min-h-[44px] rounded-xl border-2 border-dashed border-[#a88227] bg-[#fff8e1] px-3 py-2 text-[11px] sm:text-xs font-mono font-black text-[#5c4206] cursor-pointer hover:brightness-105 active:scale-[0.99] transition-[transform,filter] focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
        >
          {ngxOwned
            ? '◆ 1 secret fighter hidden — NGX is OFF, turn it on at the Door to reveal them'
            : '◆ 1 secret fighter locked in NGX — tap the ??? tile (golden stops + alien guest judges too)'}
        </button>
      )}
      {toast &&
        createPortal(
          <div
            role="status"
            className="roster-toast fixed left-1/2 z-50 w-max max-w-[92vw] rounded-xl border-2 border-[#2b211c] bg-[#2b211c] text-[#f6e59d] px-4 py-2.5 text-center text-sm font-mono font-black shadow-[0_10px_26px_rgba(43,33,28,0.5)]"
            style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 4.75rem)' }}
          >
            {toast}
          </div>,
          document.body
        )}

      {/* 4. Lock in. On a phone it's pinned above the conveyor so it's always under your thumb. */}
      {onConfirm && (
        <>
          <button
            type="button"
            onClick={lockIn}
            aria-label={`${confirmLabel}: ${activeSkin.name}`}
            className="relative z-10 hidden lg:flex w-full min-h-[56px] px-4 py-3 rounded-xl plaque-btn-coral text-[#231714] font-display font-black uppercase tracking-wide text-xl items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e97767] active:scale-[0.99] transition-transform duration-150"
          >
            <span className="min-w-0 truncate">LOCK IN — {activeSkin.name}</span>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </button>
          <div aria-hidden="true" className="h-16 lg:hidden" />
          {createPortal(
            <button
              type="button"
              onClick={lockIn}
              aria-label={`${confirmLabel}: ${activeSkin.name}`}
              className="fixed inset-x-3 z-40 lg:hidden min-h-[56px] px-3 py-2 rounded-xl plaque-btn-coral text-[#231714] font-display font-black uppercase tracking-wide text-base flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e97767] active:scale-[0.99] transition-transform duration-150"
              style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 0.5rem)' }}
            >
              <RosterCard
                skinId={activeSkin.id}
                alt=""
                eager
                className="w-9 h-9 shrink-0 rounded-md border-2 border-[#6e1f14] bg-[#f7ecd2] overflow-hidden"
                imgClassName="scale-[1.18] origin-top"
              />
              <span key={activeSkin.id} className="roster-p1-swap truncate min-w-0">
                LOCK IN — {activeSkin.name}
              </span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>,
            document.body
          )}
        </>
      )}
    </div>
  );
};
