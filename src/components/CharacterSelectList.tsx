import React, { useEffect, useRef, useState } from 'react';
import { keyBelongsToDialog } from '../utils/useDialogFocus';
import { createPortal } from 'react-dom';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, LockIcon } from 'lucide-react';
import type { PlayerSkin, PlayerSkinId } from '../types/game';
import { getAssProfile } from '../utils/assEngine';
import { sounds, triggerHaptic } from '../utils/audio';
import { PLAYER_SKINS, getPlayerSkin } from '../utils/gameData';
import { PORTRAIT_URL, isNgxActive, isNgxOwnedCached } from '../utils/portrait';
import { ROSTER_CARDS, SECRET_CARD, preloadRosterCard } from '../utils/rosterCards';
import { CharacterPortraitCircle } from './GameIcons';

interface CharacterSelectListProps {
  playerSkinId: PlayerSkinId;
  onSelectPlayerSkin: (skinId: PlayerSkinId) => void;
  /** When provided, renders as the full-screen "Who" page */
  onConfirm?: () => void;
  onBack?: () => void;
  confirmLabel?: string;
  backLabel?: string;
  ngxVersion?: number; // changes when NGX is bought or switched, so the list re-renders
}

interface RosterCardProps {
  skinId: PlayerSkinId;
  alt: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  secret?: boolean;
}

// The drawn card, or the coded portrait if the image fails to load.
const RosterCard: React.FC<RosterCardProps> = ({ skinId, alt, className, imgClassName, eager, secret }) => {
  const [failed, setFailed] = useState(false);
  const src = secret ? SECRET_CARD : ROSTER_CARDS[skinId];
  useEffect(() => {
    setFailed(false);
  }, [src]);
  return !src || failed ? (
    <div className={className}>
      <CharacterPortraitCircle skinId={skinId} className="w-full h-full border-0" />
    </div>
  ) : (
    <div className={className}>
      <img
        src={src}
        alt={alt}
        width={512}
        height={512}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'low'}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover object-top ${imgClassName ?? ''}`}
      />
    </div>
  );
};
const WHO_SCREEN_CSS = `
.who-tile:hover, .who-tile:focus-visible {
  outline: 3px solid #c9973f; outline-offset: 2px;
}
.who-tile.roster-cursor { outline: 3px dashed #c9973f; outline-offset: 3px; }
.who-tile-selected {
  box-shadow:
    inset 0 0 0 5px #c0392b,
    inset 0 0 0 6px #fffaf0,
    0 4px 0 rgba(74,46,32,0.22), 0 12px 24px rgba(74,46,32,0.22);
}
.roster-tile.midwife-secret-tile { outline: 2px solid rgba(192,57,43,0.45); }
.midwife-p1-card.who-p1 { outline: 2px solid rgba(192,57,43,0.45); outline-offset: 2px; }
@media (max-width: 639.98px) {
  .who-hero {
    position: relative;
    grid-template-columns: minmax(0, 36%) minmax(0, 1fr);
    gap: 10px;
    padding: 14px 12px 12px;
    border: 3px solid #c9973f;
    border-radius: 14px;
    background-color: #f7ecd2;
    box-shadow:
      inset 0 0 0 6px #c0392b,
      inset 0 0 0 8px #fffaf0,
      0 4px 0 rgba(74,46,32,0.22), 0 12px 24px rgba(74,46,32,0.22);
  }
  .who-hero::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    pointer-events: none; z-index: 30;
    background-image:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E"),
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E"),
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E"),
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E");
    background-size: 12px 12px; background-repeat: no-repeat;
    background-position: 3px 3px, calc(100% - 3px) 3px, 3px calc(100% - 3px), calc(100% - 3px) calc(100% - 3px);
  }
  .who-p1 {
    border: 0; box-shadow: none; background: transparent;
    padding: 20px 2px 2px;
  }
  .who-p1::before, .who-hero-diamond { display: none; }
  .midwife-p1-card.who-p1 { outline: none; }
  .who-player-tab { top: -4px; }
  .who-p1-tab, .who-p1-seal { top: 24px; }
  .who-p1-tab { left: 4px; }
  .who-p1-seal { right: 4px; }
  .who-p1-name { font-size: 15px; line-height: 1.05; overflow-wrap: break-word; }
  .who-stats {
    border: 0; box-shadow: none; background: transparent;
    padding: 2px 0;
  }
}
`;
// Each stat's range across the whole roster, so the bars compare fighters fairly.
const STAT_RANGES = ([
  {
    label: 'Speed',
    key: 'pushSpeedMult',
    color: 'bg-[#c9973f]'
  },
  {
    label: 'Grip',
    key: 'tensileStrengthMult',
    color: 'bg-[#6fae9c]'
  },
  {
    label: 'Power',
    key: 'bonusWeightMult',
    color: 'bg-[#c0392b]'
  },
  {
    label: 'Gas',
    key: 'fartVentMult',
    color: 'bg-[#d98a5f]'
  }
] as const).map((stat) => {
  const values = PLAYER_SKINS.map((skin) => getAssProfile(skin.id).gameplay[stat.key]);
  return {
    ...stat,
    min: Math.min(...values),
    max: Math.max(...values)
  };
});
export const CharacterSelectList: React.FC<CharacterSelectListProps> = ({
  playerSkinId,
  onSelectPlayerSkin,
  onConfirm,
  onBack,
  confirmLabel = 'LOCK IN & OPEN EAT MENU',
  backLabel = 'Door',
  ngxVersion = 0
}) => {
  const ngxActive = isNgxActive();
  const roster = PLAYER_SKINS;
  const isLocked = (skin: PlayerSkin) => !!skin.ngx && !ngxActive;
  const [midwifeRevealed, setMidwifeRevealed] = useState(() => {
    try {
      return localStorage.getItem('msa_midwife_revealed') === '1';
    } catch {
      return false;
    }
  });
  const [showRevealBanner, setShowRevealBanner] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const secretTileRef = useRef<HTMLButtonElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastTapRef = useRef<{ id: PlayerSkinId; at: number } | null>(null);
  const lastKeyPickAtRef = useRef(0);
  const showToast = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  };
  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);
  useEffect(() => {
    if (!ngxActive || midwifeRevealed) return;
    const tile = secretTileRef.current;
    if (!tile) return;
    let revealTimer: number | undefined;
    const reveal = () => {
      setIsRevealing(true);
      setShowRevealBanner(true);
      sounds.playGloveSnap();
      triggerHaptic([30, 40, 60]);
      revealTimer = window.setTimeout(() => {
        setMidwifeRevealed(true);
        setIsRevealing(false);
        try {
          localStorage.setItem('msa_midwife_revealed', '1');
        } catch {}
      }, 350);
    };
    if (typeof IntersectionObserver > 'u') reveal();
    else {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.4)) {
            observer.disconnect();
            reveal();
          }
        },
        {
          threshold: [0.4]
        }
      );
      observer.observe(tile);
      return () => {
        observer.disconnect();
        window.clearTimeout(revealTimer);
      };
    }
    return () => {
      window.clearTimeout(revealTimer);
    };
  }, [ngxActive, midwifeRevealed]);
  // Its own timer: the reveal above finishes first, and its cleanup would cancel this one
  useEffect(() => {
    if (!showRevealBanner) return;
    const timer = window.setTimeout(() => setShowRevealBanner(false), 4000);
    return () => window.clearTimeout(timer);
  }, [showRevealBanner]);
  const isStandalonePage = !!onConfirm;
  const activeSkin = getPlayerSkin(playerSkinId);
  const activeAss = getAssProfile(activeSkin.id);
  const activeIndex = Math.max(
    0,
    roster.findIndex((t) => t.id === playerSkinId)
  );
  const statBars = (() => {
    const stats = activeAss.gameplay;
    return STAT_RANGES.map(({ label, key, color, min, max }) => {
      const value = stats[key];
      const ratio = max > min ? (value - min) / (max - min) : 0.5;
      return {
        label,
        pct: Math.round((6 + ratio * 94) * 10) / 10,
        val: `${value.toFixed(2)}x`,
        color
      };
    });
  })();
  const [cursorIndex, setCursorIndex] = useState(activeIndex);
  const [usingKeyboard, setUsingKeyboard] = useState(false);
  useEffect(() => {
    setCursorIndex(activeIndex);
  }, [activeIndex]);
  const handleConfirm = () => {
    if (onConfirm) {
      sounds.playStepUnlock();
      triggerHaptic([24, 18, 35]);
      onConfirm();
    }
  };
  const handleLockedFighter = () => {
    sounds.playClick();
    triggerHaptic([10, 30, 10]);
    if (isNgxOwnedCached()) {
      showToast('◆ NGX is OFF — turn it on at the Door');
    } else {
      showToast('◆ Secret fighter — in the $5 NGX Pass on Portrait');
      window.open(PORTRAIT_URL, '_blank', 'noopener');
    }
  };
  const handlePick = (skinId: PlayerSkinId) => {
    onSelectPlayerSkin(skinId);
    sounds.playSquish();
    triggerHaptic([16]);
  };
  const handleSelectTile = (skinId: PlayerSkinId, index: number) => {
    if (Date.now() - lastKeyPickAtRef.current < 120) return;
    setCursorIndex(index);
    const skin = PLAYER_SKINS.find((s) => s.id === skinId);
    if (skin && isLocked(skin)) {
      lastTapRef.current = null;
      handleLockedFighter();
      return;
    }
    const now = Date.now();
    const lastTap = lastTapRef.current;
    // Double-tap your current fighter to lock in
    if (onConfirm && playerSkinId === skinId && lastTap && lastTap.id === skinId && now - lastTap.at < 400) {
      lastTapRef.current = null;
      handleConfirm();
    } else {
      lastTapRef.current = {
        id: skinId,
        at: now
      };
      handlePick(skinId);
    }
  };
  useEffect(() => {
    if (!isStandalonePage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (keyBelongsToDialog(e)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const step = window.innerWidth >= 1024 ? 7 : 4;
      const lastIndex = roster.length - 1;
      const moveCursor = (to: number) => {
        const index = Math.max(0, Math.min(lastIndex, to));
        setCursorIndex(index);
        setUsingKeyboard(true);
        preloadRosterCard(roster[index].id);
        tileRefs.current[index]?.focus();
        triggerHaptic([12]);
      };
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        moveCursor(cursorIndex + 1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        moveCursor(cursorIndex - 1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        const down = cursorIndex + step;
        moveCursor(
          down <= lastIndex
            ? down
            : step === 4 && (cursorIndex === 9 || cursorIndex === 10)
              ? lastIndex
              : cursorIndex
        );
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        moveCursor(step === 4 && cursorIndex === lastIndex ? 9 : cursorIndex - step);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        const button = target?.closest?.('button');
        if (button && !button.hasAttribute('data-roster-tile')) return;
        e.preventDefault();
        lastKeyPickAtRef.current = Date.now();
        const skin = roster[cursorIndex];
        if (isLocked(skin)) {
          handleLockedFighter();
        } else if (e.code === 'Enter' && skin.id === playerSkinId) {
          handleConfirm();
        } else {
          handlePick(skin.id);
        }
      } else if (e.code === 'Escape' && onBack) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cursorIndex, playerSkinId, ngxActive, isStandalonePage, onBack, onConfirm, onSelectPlayerSkin]);
  return (
    <div
      role="radiogroup"
      aria-label="Pick your challenger roster"
      className={`roster-panel card-frame relative overflow-hidden ${isStandalonePage ? 'max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-3 sm:space-y-4' : 'p-4 sm:p-5 space-y-3'}`}
    >
      <style>{WHO_SCREEN_CSS}</style>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='84' height='84' viewBox='0 0 84 84'%3E%3Cpolygon points='42,6 78,42 42,78 6,42' fill='none' stroke='%23c9973f' stroke-opacity='0.16' stroke-width='2'/%3E%3C/svg%3E\")",
          backgroundSize: '84px 84px'
        }}
      />
      <div className="relative z-10 text-center">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={`Back to ${backLabel}`}
            className="plaque-btn absolute left-0 top-1/2 -translate-y-1/2 min-h-[44px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
        )}
        <h1
          className="name-treatment font-black leading-none text-[clamp(1rem,5.5vw,1.5rem)] px-[76px] sm:text-[clamp(1.45rem,7vw,3.4rem)] sm:px-0"
          style={{
            textShadow: '0 3px 0 #f6e59d, 0 5px 0 rgba(74,46,32,0.22)'
          }}
        >
          Pick Your Challenger
        </h1>
      </div>
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border-2 border-[#c9973f] bg-[#fffaf0] px-2.5 sm:px-4 py-1.5 text-[10px] sm:text-xs font-mono font-bold text-[#4a3a31]">
        <span className="uppercase whitespace-nowrap tabular-nums">
          {'Step 1 of 4 · '}
          {ngxActive ? `${roster.length} Fighters Ready` : '12 Fighters + 1 Secret'}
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
      <div className="who-hero relative z-10 grid grid-cols-[minmax(0,36%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,38%)_minmax(0,1fr)] gap-2 sm:gap-4 items-stretch">
        <div
          key={activeSkin.id}
          className={`who-p1 roster-p1-swap card-frame card-frame-selected relative px-2 pt-6 pb-3 sm:px-3.5 sm:pb-3.5 text-center min-w-0 ${activeSkin.id === 'midwife' ? 'midwife-p1-card' : ''}`}
        >
          <span
            aria-hidden="true"
            className="who-hero-diamond absolute top-1/2 -left-[7px] -translate-y-1/2 z-20 w-3 h-3 rotate-45 bg-[#c9973f] border-[1.5px] border-[#6e1f14]"
          />
          <span
            aria-hidden="true"
            className="who-hero-diamond absolute top-1/2 -right-[7px] -translate-y-1/2 z-20 w-3 h-3 rotate-45 bg-[#c9973f] border-[1.5px] border-[#6e1f14]"
          />
          <span
            aria-hidden="true"
            className="who-hero-diamond absolute -bottom-[7px] left-1/2 -translate-x-1/2 z-20 w-3 h-3 rotate-45 bg-[#c9973f] border-[1.5px] border-[#6e1f14]"
          />
          <span className="who-player-tab absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#c0392b] border-2 border-[#6e1f14] px-3 py-0.5 text-[10px] sm:text-xs font-mono font-black uppercase text-white shadow-[0_2px_0_#6e1f14]">
            Player 1
          </span>
          <span className="who-p1-tab absolute top-3.5 left-3.5 z-10 rounded-md bg-[#e8d5ae] border-2 border-[#c9973f] px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono font-black tabular-nums text-[#6e1f14] shadow-[0_2px_0_rgba(74,46,32,0.22)]">
            {String(activeIndex + 1).padStart(2, '0')}
          </span>
          <span className="who-p1-seal gold-seal absolute top-3.5 right-3.5 z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center">
            <CheckIcon className="w-3.5 h-3.5 stroke-[3.5]" />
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
          <p className="text-[10px] sm:text-xs font-mono font-semibold max-sm:leading-tight text-[#5f4a3d] sm:truncate">
            {activeSkin.demographic}
          </p>
          <p className="mt-1 text-[9px] sm:text-[11px] font-mono font-black uppercase tracking-wide text-[#c0392b] max-sm:leading-tight sm:truncate">
            {activeAss.gameplay.playstyleTitle}
          </p>
          {activeSkin.id === 'midwife' && (
            <p className="gold-seal mt-1.5 inline-block rounded-md px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-black uppercase tracking-wide text-[#6e1f14]">
              ◆ Skin Only — Big Pete Stats
            </p>
          )}
        </div>
        <div className="who-stats plaque-panel relative rounded-xl px-2.5 sm:px-4 py-3 flex flex-col min-w-0">
          <div key={activeSkin.id} className="roster-p1-swap">
            <p className="text-[11px] sm:text-sm text-[#4a3a31] leading-snug break-words">{activeSkin.bio}</p>
            <p className="mt-2 pt-2 border-t border-[#d8c8af] text-[10px] sm:text-xs font-mono font-semibold text-[#2b211c]">
              {activeAss.gameplay.playstyleSummary}
            </p>
          </div>
          <div className="mt-auto pt-3 space-y-1.5 sm:space-y-2">
            {statBars.map((bar) => (
              <div
                key={bar.label}
                className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tabular-nums"
                role="img"
                aria-label={`${bar.label} ${bar.val}`}
              >
                <span className="w-8 sm:w-14 shrink-0 font-bold text-[#4a3a31]">{bar.label}</span>
                <span
                  className="relative flex-1 h-2.5 sm:h-3.5 rounded-[3px] border border-[#b5a085]/60 bg-[#e6d9c3] overflow-hidden"
                  aria-hidden="true"
                >
                  <span
                    className={`absolute inset-0 origin-left rounded-[2px] transition-transform duration-300 ease-out ${bar.color}`}
                    style={{
                      transform: `scaleX(${bar.pct / 100})`
                    }}
                  />
                  {Array.from({
                    length: 9
                  }).map((e, t) => (
                    <span
                      key={t}
                      className="absolute inset-y-0 w-[2px] bg-[#fffaf0]/70"
                      style={{
                        left: `${(t + 1) * 10}%`
                      }}
                    />
                  ))}
                </span>
                <span className="w-8 sm:w-10 shrink-0 text-right font-black text-[#2b211c]">{bar.val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Pinned under the top bar, because on a phone Brenda's tile is well below the top of the roster */}
      {showRevealBanner &&
        createPortal(
          <button
            type="button"
            onClick={() => setShowRevealBanner(false)}
            aria-label="Dismiss reveal banner"
            className="fixed top-[60px] inset-x-3 mx-auto max-w-xl z-50 min-h-[52px] rounded-2xl card-frame-sm px-4 py-2.5 text-center font-display font-black text-[#6e1f14] animate-panel-pop cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
          >
            ◆ SECRET FIGHTER REVEALED — NURSE BRENDA
          </button>,
          document.body
        )}
      <div className="relative z-10 grid grid-cols-4 lg:grid-cols-7 gap-1.5 sm:gap-2.5">
        {roster.map((skin, index) => {
          const isSelected = playerSkinId === skin.id;
          const locked = isLocked(skin);
          const hidden = !!skin.secret && (!ngxActive || (!midwifeRevealed && !isRevealing));
          const hasCursor = usingKeyboard && cursorIndex === index;
          return (
            <button
              key={skin.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              ref={(el) => {
                tileRefs.current[index] = el;
                if (skin.secret) {
                  secretTileRef.current = el;
                }
              }}
              data-roster-tile=""
              aria-label={hidden ? 'Secret NGX fighter, locked' : locked ? `${skin.name}, NGX locked` : skin.name}
              onClick={() => handleSelectTile(skin.id, index)}
              onMouseEnter={() => preloadRosterCard(skin.id)}
              onTouchStart={() => preloadRosterCard(skin.id)}
              onFocus={() => setCursorIndex(index)}
              className={`who-tile roster-tile card-frame-sm group relative px-1.5 pt-4 pb-1.5 text-center transition-[transform,opacity] duration-150 [content-visibility:auto] [contain-intrinsic-size:auto_104px] sm:[contain-intrinsic-size:auto_136px] cursor-pointer active:scale-[0.96] flex flex-col items-center gap-1 min-h-[104px] sm:min-h-[136px] focus-visible:outline-none ${skin.secret ? 'midwife-secret-tile col-span-2 col-start-2 lg:col-span-1 lg:col-start-auto' : ''} ${isSelected ? 'who-tile-selected -translate-y-1 z-10' : 'hover:-translate-y-0.5'} ${hasCursor ? 'roster-cursor' : ''}`}
            >
              {isSelected ? (
                <>
                  <span className="absolute top-1.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7665] leading-none tabular-nums z-20">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span
                    aria-label="Selected"
                    className="gold-seal absolute top-1 right-1 w-4.5 h-4.5 rounded-full flex items-center justify-center z-20"
                  >
                    <CheckIcon className="w-2.5 h-2.5 stroke-[3.5]" />
                  </span>
                </>
              ) : (
                <span className="absolute top-1.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7665] leading-none tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
              )}
              {locked && (
                <span className="ngx-badge absolute top-1 right-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2b211c] text-[#f6e59d] text-[8.5px] font-mono font-black z-20">
                  <LockIcon className="w-2.5 h-2.5" />◆ NGX
                </span>
              )}
              <RosterCard
                skinId={skin.id}
                secret={hidden}
                alt={hidden ? 'Secret fighter' : `${skin.name} roster card`}
                className={`w-full aspect-square rounded-lg border-2 overflow-hidden transition-transform duration-100 ${isSelected ? 'scale-[1.03] border-[#c9973f] ring-1 ring-[#c0392b]' : 'border-[#c9973f]/60 group-hover:scale-[1.03]'}`}
                imgClassName={`scale-[1.18] origin-top ${isRevealing && skin.id === 'midwife' ? 'midwife-reveal-flip' : ''}`}
              />
              <div className="w-full min-w-0 mt-0.5 rounded-b-[6px] border-t-2 border-[#c9973f]/70 bg-[#f7ecd2] px-0.5 py-1">
                <div className="name-treatment text-[clamp(8.5px,2.6vw,10px)] sm:text-[12.5px] leading-tight line-clamp-3 sm:line-clamp-2 break-words">
                  {hidden ? '???' : skin.name}
                </div>
                <div
                  className={`text-[8px] tracking-[-0.06em] sm:tracking-normal sm:text-[9.5px] font-mono font-semibold leading-tight line-clamp-4 sm:line-clamp-2 break-words ${skin.secret ? 'text-[#c0392b]' : 'text-[#5f4a3d]'}`}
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
          onClick={handleLockedFighter}
          className="relative z-10 w-full min-h-[44px] rounded-xl border-2 border-dashed border-[#a88227] bg-[#fff8e1] px-3 py-2 text-[11px] sm:text-xs font-mono font-black text-[#5c4206] cursor-pointer hover:brightness-105 active:scale-[0.99] transition-[transform,filter] focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
        >
          {isNgxOwnedCached()
            ? '◆ 1 secret fighter hidden — NGX is OFF, turn it on at the Door to reveal them'
            : '◆ 1 secret fighter locked in NGX — tap the ??? tile (golden stops + alien guest judges too)'}
        </button>
      )}
      {onConfirm && (
        <>
          <button
            type="button"
            onClick={handleConfirm}
            aria-label={`${confirmLabel}: ${activeSkin.name}`}
            className="relative z-10 hidden lg:flex w-full min-h-[56px] px-4 py-3 rounded-xl plaque-btn-coral text-[#231714] font-display font-black uppercase tracking-wide text-xl items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e97767] active:scale-[0.99] transition-transform duration-150"
          >
            <span className="min-w-0 truncate">
              {'LOCK IN — '}
              {activeSkin.name}
            </span>
            <ArrowRightIcon className="w-5 h-5 shrink-0" />
          </button>
          <div aria-hidden="true" className="h-16 lg:hidden" />
        </>
      )}
      {onConfirm &&
        createPortal(
          <button
            type="button"
            onClick={handleConfirm}
            aria-label={`${confirmLabel}: ${activeSkin.name}`}
            className="fixed inset-x-3 z-40 lg:hidden min-h-[56px] px-3 py-2 rounded-xl plaque-btn-coral text-[#231714] font-display font-black uppercase tracking-wide text-base flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e97767] active:scale-[0.99] transition-transform duration-150"
            style={{
              bottom: 'calc(4rem + env(safe-area-inset-bottom) + 0.5rem)'
            }}
          >
            <RosterCard
              skinId={activeSkin.id}
              alt=""
              eager
              className="w-9 h-9 shrink-0 rounded-md border-2 border-[#6e1f14] bg-[#f7ecd2] overflow-hidden"
              imgClassName="scale-[1.18] origin-top"
            />
            <span key={activeSkin.id} className="roster-p1-swap truncate min-w-0">
              {'LOCK IN — '}
              {activeSkin.name}
            </span>
            <ArrowRightIcon className="w-5 h-5 shrink-0" />
          </button>,
          document.body
        )}
      {toast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="roster-toast fixed left-1/2 z-50 w-max max-w-[92vw] rounded-xl border-2 border-[#2b211c] bg-[#2b211c] text-[#f6e59d] px-4 py-2.5 text-center text-sm font-mono font-black shadow-[0_10px_26px_rgba(43,33,28,0.5)]"
            style={{
              bottom: 'calc(4rem + env(safe-area-inset-bottom) + 4.75rem)'
            }}
          >
            {toast}
          </div>,
          document.body
        )}
    </div>
  );
};
