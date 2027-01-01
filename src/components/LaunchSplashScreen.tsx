import React, { useCallback, useEffect, useRef, useState } from 'react';
import { keyBelongsToDialog } from '../utils/useDialogFocus';
import { ArrowRightIcon, CircleQuestionMarkIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import { sounds, triggerHaptic } from '../utils/audio';

interface LaunchSplashScreenProps {
  onEnter: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  ngxOwned?: boolean;
  ngxOn?: boolean;
  onToggleNgx?: () => void;
  onOpenHelp?: () => void;
  returning?: boolean; // has played before: show their fighter instead of the card fan
  continueLabel?: string;
  currentFighterName?: string;
  currentFighterCardSrc?: string;
  climbProgress?: number; // 0..1
}

// The four cards fanned across the door for first-time players.
const FAN_CARDS = [
  { src: '/assets/roster/01-big-pete.webp', name: 'Big Pete', rot: -6, tx: -93, ty: 8, z: 1 },
  { src: '/assets/roster/02-ol-nancy.webp', name: 'Ol’ Nancy', rot: -2, tx: -31, ty: -8, z: 3 },
  { src: '/assets/roster/03-bubba-joe.webp', name: 'Bubba Joe', rot: 2, tx: 31, ty: -8, z: 3 },
  { src: '/assets/roster/04-tina-mae.webp', name: 'Tina-Mae', rot: 6, tx: 93, ty: 8, z: 1 }
];

const DOOR_CSS = `
.door-fan-card {
  transform: translate(calc(-50% + var(--tx)), var(--ty)) rotate(var(--rot));
  animation: door-fan-sway 6s ease-in-out infinite alternate;
}
@keyframes door-fan-sway {
  from { transform: translate(calc(-50% + var(--tx)), var(--ty)) rotate(calc(var(--rot) - 1deg)); }
  to   { transform: translate(calc(-50% + var(--tx)), var(--ty)) rotate(calc(var(--rot) + 1deg)); }
}
.door-poster-opening { animation: door-poster-open 650ms ease-out forwards; }
@keyframes door-poster-open {
  0% { transform: scale(1); filter: brightness(1); }
  55% { transform: scale(0.992); filter: brightness(1.06); }
  100% { transform: scale(1.012); filter: brightness(1.14); }
}
.door-reveal-flash {
  position: absolute; inset: 0; pointer-events: none; z-index: 40; opacity: 0;
  background: radial-gradient(ellipse at 50% 42%, #fffdf4 0%, #faf3e6 42%, rgba(250,243,230,0) 82%);
}
.door-poster-opening .door-reveal-flash { animation: door-reveal-flash 650ms ease-in forwards; }
@keyframes door-reveal-flash {
  0%, 35% { opacity: 0; }
  78% { opacity: 0.55; }
  100% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .door-fan-card, .door-poster-opening, .door-poster-opening .door-reveal-flash {
    animation: none;
  }
}
`;
const PILL_CLASS =
  'gold-seal min-h-[44px] px-3 sm:px-4 rounded-full font-display font-black text-xs sm:text-sm text-[#6e1f14] inline-flex items-center justify-center gap-1 cursor-pointer hover:brightness-105 active:scale-95 transition-[transform,opacity,background-color,border-color,filter] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c9973f]/70';
const ROUND_BUTTON_CLASS =
  'gold-seal w-11 h-11 shrink-0 rounded-full text-[#6e1f14] flex items-center justify-center cursor-pointer hover:brightness-105 active:scale-95 transition-[transform,opacity,background-color,border-color,filter] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c9973f]/70';
export const LaunchSplashScreen: React.FC<LaunchSplashScreenProps> = ({
  onEnter,
  soundEnabled = true,
  onToggleSound,
  ngxOwned = false,
  ngxOn = false,
  onToggleNgx,
  onOpenHelp,
  returning = false,
  continueLabel,
  currentFighterName,
  currentFighterCardSrc,
  climbProgress
}) => {
  const [phase, setPhase] = useState<'idle' | 'opening'>('idle');
  const [isHighlighted, setIsHighlighted] = useState(false);
  const triggeredRef = useRef(false);
  const enterTimerRef = useRef<number | null>(null);
  const lastHighlightHapticRef = useRef(0);
  const handleHighlight = useCallback(() => {
    if (triggeredRef.current) return;
    setIsHighlighted(true);
    const now = performance.now();
    if (now - lastHighlightHapticRef.current > 420) {
      lastHighlightHapticRef.current = now;
      triggerHaptic([18, 22, 26]);
      sounds.playStallHoverChoir();
    }
  }, []);
  const handleClearHighlight = useCallback(() => {
    if (!triggeredRef.current) {
      setIsHighlighted(false);
    }
  }, []);
  const handleEnter = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setIsHighlighted(true);
    setPhase('opening');
    sounds.playStallOpenChoirAndPlonk();
    triggerHaptic([35, 30, 65, 45, 110]);
    const t = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    enterTimerRef.current = window.setTimeout(
      () => {
        onEnter();
      },
      t ? 0 : 650
    );
  }, [onEnter]);
  useEffect(
    () => () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
      }
    },
    []
  );
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (keyBelongsToDialog(e)) return;
      const t = e.target as HTMLElement | null;
      if (!(
        (t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'INPUT')) ||
        (e.code !== 'Enter' && e.code !== 'Space')
      )) {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEnter]);
  const showFighterCard = returning && !!currentFighterCardSrc;
  const climbPct =
    typeof climbProgress == 'number' && Number.isFinite(climbProgress)
      ? Math.max(0, Math.min(1, climbProgress)) * 100
      : null;
  return (
    <div className="fixed inset-0 z-[70] tile-grime-surface p-3 select-none overflow-hidden">
      <style>{DOOR_CSS}</style>
      <div
        className={`card-frame relative flex h-full min-h-0 flex-col overflow-hidden px-4 pt-5 pb-5 sm:px-6 sm:pt-6 ${phase === 'opening' ? 'door-poster-opening' : ''}`}
      >
        <div className="relative z-20 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://thefineline.io/portrait"
              target="_blank"
              rel="noopener noreferrer"
              className={PILL_CLASS}
            >
              Portrait
            </a>
            {!ngxOwned && (
              <a
                href="https://thefineline.io/portrait"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="◆ NGX $5 Pass — golden stops · alien judges · secret fighter"
                title="◆ NGX $5 Pass — golden stops · alien judges · secret fighter"
                className={PILL_CLASS}
              >
                ◆ NGX $5
              </a>
            )}
            {ngxOwned && onToggleNgx && (
              <button
                type="button"
                onClick={onToggleNgx}
                aria-pressed={ngxOn}
                className={`${PILL_CLASS} ngx-toggle ${ngxOn ? '' : 'opacity-75 saturate-50'}`}
              >
                {'◆ NGX '}
                {ngxOn ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                aria-label="How to play"
                title="How to play"
                className={ROUND_BUTTON_CLASS}
              >
                <CircleQuestionMarkIcon className="w-5 h-5" />
              </button>
            )}
            {onToggleSound && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSound();
                }}
                aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className={ROUND_BUTTON_CLASS}
              >
                {soundEnabled ? (
                  <Volume2Icon className="w-5 h-5" />
                ) : (
                  <VolumeXIcon className="w-5 h-5 opacity-60" />
                )}
              </button>
            )}
          </div>
        </div>
        <div className="relative z-10 mt-2 text-center sm:mt-4">
          <h1
            className="name-treatment font-black leading-[0.95] tracking-[0.01em] text-[clamp(44px,min(13vw,16vh),96px)]"
            style={{
              textShadow: '0 3px 0 #f6e59d, 0 6px 0 rgba(74,46,32,0.22)'
            }}
          >
            My Second
            <br />
            Asshole
          </h1>
          <p className="mt-2 font-display text-base font-bold text-[#5c4a40] sm:text-xl">
            Some meals stay with you.
          </p>
        </div>
        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-3">
          {showFighterCard ? (
            <figure className="flex max-h-full flex-col items-center">
              <div className="card-frame-sm w-[min(58vw,240px,42vh)] p-2">
                <img
                  src={currentFighterCardSrc}
                  alt={currentFighterName ? `${currentFighterName} roster card` : 'Your fighter roster card'}
                  width={512}
                  height={512}
                  decoding="async"
                  draggable={false}
                  className="aspect-square w-full rounded-[6px] object-cover object-top"
                />
                {currentFighterName && (
                  <figcaption className="name-treatment mt-1.5 truncate text-center text-base leading-tight sm:text-lg">
                    {currentFighterName}
                  </figcaption>
                )}
              </div>
              {climbPct !== null && (
                <div
                  role="progressbar"
                  aria-label="Climb progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(climbPct)}
                  className="mt-3 h-3.5 w-[min(70vw,320px)] overflow-hidden rounded-full border-2 border-[#c9973f] bg-[#fffaf0] shadow-[0_2px_0_rgba(74,46,32,0.22)]"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${climbPct}%`,
                      background: 'linear-gradient(90deg, #c9973f 0%, #e97767 62%, #c0392b 100%)'
                    }}
                  />
                </div>
              )}
            </figure>
          ) : (
            <div aria-label="Roster preview" className="relative h-full w-full max-w-3xl">
              {FAN_CARDS.map((card, index) => (
                <figure
                  key={card.src}
                  className="door-fan-card card-frame-sm absolute left-1/2 top-1/2 w-[clamp(88px,min(27vw,34vh),200px)] p-1.5"
                  style={{
                    '--tx': `${card.tx}%`,
                    '--ty': `calc(-50% + ${card.ty}px)`,
                    '--rot': `${card.rot}deg`,
                    zIndex: card.z,
                    animationDelay: `${index * -1.5}s`
                  } as React.CSSProperties}
                >
                  <img
                    src={card.src}
                    alt={`${card.name} roster card`}
                    width={512}
                    height={512}
                    loading={index < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                    draggable={false}
                    className="aspect-square w-full rounded-[6px] object-cover object-top"
                  />
                  <figcaption className="name-treatment mt-1 truncate text-center text-[10px] leading-tight sm:text-xs">
                    {card.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
        <div className="relative z-20 flex items-center justify-center">
          <button
            type="button"
            onMouseEnter={handleHighlight}
            onMouseLeave={handleClearHighlight}
            onFocus={handleHighlight}
            onBlur={handleClearHighlight}
            onPointerDown={handleHighlight}
            onClick={handleEnter}
            className={`plaque-btn-coral inline-flex min-h-[52px] w-full max-w-md items-center justify-center gap-2.5 rounded-full px-6 py-2.5 font-display font-bold text-[#231714] cursor-pointer transition-[transform,opacity,background-color,border-color,filter] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c9973f]/70 ${continueLabel ? 'text-sm sm:text-lg' : 'text-base sm:text-lg'} ${isHighlighted ? 'ring-4 ring-[#f6e59d]/80 scale-[1.02]' : ''}`}
          >
            <img
              src="/favicon-32.png"
              alt=""
              aria-hidden="true"
              width={24}
              height={24}
              decoding="async"
              className="h-6 w-6 shrink-0 rounded-md"
            />
            <span className="text-center leading-tight">
              {phase === 'opening'
                ? 'Entering...'
                : (continueLabel ?? (returning ? 'PLAY — back to Where' : 'PLAY'))}
            </span>
            <ArrowRightIcon className="h-4 w-4 shrink-0" />
          </button>
        </div>
        <div aria-hidden="true" className="door-reveal-flash" />
      </div>
    </div>
  );
};
