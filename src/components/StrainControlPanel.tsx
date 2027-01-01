import React, { useEffect, useRef } from 'react';
import { HandIcon, RulerIcon, ScissorsIcon, WindIcon, ZapIcon, ZoomInIcon } from 'lucide-react';
import type { GameMode, PoopExpression, PoopQualityTier } from '../types/game';
import { QUALITY_TIERS } from '../utils/gameData';
import { CrownGoldIcon, WaterFlushIcon } from './GameIcons';

interface StrainControlPanelProps {
  gameMode: GameMode;
  lengthCm: number;
  weightGrams: number;
  waterRemainingCm: number;
  precisionTargetCm?: number;
  qualityScore: number;
  qualityTier: PoopQualityTier;
  tension?: number;
  isPushing: boolean;
  isFarting: boolean;
  isPlaying: boolean;
  awaitingFlush?: boolean;
  isFlushing?: boolean;
  isInspecting?: boolean;
  inspectZoom?: number;
  showRuler?: boolean;
  onCycleInspectZoom?: () => void;
  onToggleRuler?: () => void;
  judgeGrade?: string;
  judgeHeadline?: string;
  judgeSubtext?: string;
  judgeWon?: boolean;
  measuredScore?: number;
  isGoldenAscended?: boolean;
  expression: PoopExpression;
  smackCount?: number;
  smackBonusTotal?: number;
  smackDropRiskPct?: number;
  smackRewardPreview?: number;
  onPushStart: () => void;
  onPushEnd: () => void;
  onFartStart: () => void;
  onFartEnd: () => void;
  onSnip: () => void;
  onSmackBum?: () => void;
  onFlush?: () => void;
}

export const StrainControlPanel: React.FC<StrainControlPanelProps> = ({
  gameMode,
  lengthCm,
  weightGrams,
  waterRemainingCm,
  precisionTargetCm = 26,
  qualityScore,
  qualityTier,
  tension = 0,
  isPushing,
  isFarting,
  isPlaying,
  awaitingFlush = false,
  isFlushing = false,
  isInspecting = false,
  inspectZoom = 1.35,
  showRuler = true,
  onCycleInspectZoom,
  onToggleRuler,
  judgeGrade = 'A',
  judgeHeadline = 'Specimen Ready',
  judgeSubtext = '',
  judgeWon = true,
  measuredScore,
  isGoldenAscended = false,
  smackCount = 0,
  smackBonusTotal = 0,
  smackDropRiskPct = 25,
  smackRewardPreview = 200,
  onPushStart,
  onPushEnd,
  onFartStart,
  onFartEnd,
  onSnip,
  onSmackBum,
  onFlush
}) => {
  const canSmack = isPlaying && lengthCm >= 3;
  const tierInfo = QUALITY_TIERS[qualityTier];
  const diffFromTarget = lengthCm - precisionTargetCm;
  const absDiff = Math.abs(diffFromTarget);
  const clampedTension = Math.max(0, Math.min(100, tension));
  const tensionColour =
    clampedTension >= 90
      ? '#8f261e'
      : clampedTension >= 72
        ? '#c0392b'
        : clampedTension >= 40
          ? '#e97767'
          : '#f6e59d';
  const strainGlow = isPushing ? clampedTension / 100 : (clampedTension / 100) * 0.45;
  const bindHoldPointer = (onStart: () => void, onEnd: () => void, enabled: boolean) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (enabled) {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        onStart();
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      onEnd();
    },
    onPointerCancel: () => onEnd(),
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault()
  });
  // iPhones only skip their press-and-hold behaviour if the touch itself is cancelled, which React can't do
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable && (e.target as Element | null)?.closest?.('[data-hold]')) e.preventDefault();
    };
    panel.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => panel.removeEventListener('touchstart', onTouchStart);
  }, []);
  return (
    <div
      ref={panelRef}
      className="card-frame-sm strain-panel max-sm:shrink-0 max-sm:h-[204px] p-3.5 sm:p-4 space-y-2"
      style={{
        '--strain-glow': strainGlow.toFixed(3)
      } as React.CSSProperties}
    >
      <div className="grid grid-cols-4 divide-x divide-[#cbb89e] text-center font-mono tabular-nums py-0.5">
        <div className="px-0.5 min-w-0">
          <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">
            Length
          </div>
          <div className="text-sm sm:text-base font-bold text-[#2b211c] truncate">
            {lengthCm.toFixed(1)}
            <span className="text-[10px] text-[#a84234] ml-0.5">cm</span>
          </div>
        </div>
        <div className="px-0.5 min-w-0">
          <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">Mass</div>
          <div className="text-sm sm:text-base font-bold text-[#2b211c] truncate">
            {Math.round(weightGrams)}
            <span className="text-[10px] text-[#9a6a1f] ml-0.5">g</span>
          </div>
        </div>
        <div className="px-0.5 min-w-0">
          <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">
            Quality
          </div>
          <div className="text-sm sm:text-base font-bold text-[#2b211c] truncate">
            {Math.round(qualityScore)}%
            <span className="text-[10px] text-[#9a5316] ml-0.5">{tierInfo.multiplier}x</span>
          </div>
        </div>
        {isInspecting && measuredScore !== undefined ? (
          <div className="px-0.5 min-w-0">
            <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">
              Total Pts
            </div>
            <div className="text-sm sm:text-base font-bold text-[#a84234] truncate">
              {measuredScore.toLocaleString()}
            </div>
          </div>
        ) : gameMode === 'PRECISION_SNIP' ? (
          <div className="px-0.5 min-w-0">
            <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">
              {'Line '}
              {precisionTargetCm.toFixed(0)}cm
            </div>
            <div
              className={`text-sm sm:text-base font-bold truncate ${absDiff <= 0.8 ? 'text-[#9a6a1f]' : diffFromTarget > 0 ? 'text-[#b4362a]' : 'text-[#b4473a]'}`}
            >
              {diffFromTarget >= 0 ? '+' : ''}
              {diffFromTarget.toFixed(1)}
            </div>
          </div>
        ) : (
          <div className="px-0.5 min-w-0">
            <div className="text-[10px] font-display font-bold uppercase tracking-wide text-[#6e1f14]">
              Water Gap
            </div>
            <div
              className={`text-sm sm:text-base font-bold truncate ${waterRemainingCm <= 6 ? 'text-[#b4362a]' : 'text-[#9a6a1f]'}`}
            >
              {Math.max(0, waterRemainingCm).toFixed(1)}
              <span className="text-[10px] ml-0.5">cm</span>
            </div>
          </div>
        )}
      </div>
      {awaitingFlush || isFlushing ? (
        <div className="space-y-2 animate-panel-pop">
          {isInspecting && !isFlushing && (
            <div className="flex sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-1.5 py-1 sm:px-3 sm:py-2 rounded-xl bg-[#efe2cb] border-2 border-[#6e5849]">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 flex items-center justify-center font-display font-black text-xl shrink-0 animate-stamp-slam ${judgeGrade === '?' || judgeGrade === '!' ? 'bg-[#fae8b4] border-[#6e5849] text-[#2b211c]' : isGoldenAscended ? 'bg-[#f6e59d] border-[#594726] text-[#2b211c]' : judgeWon ? 'bg-[#f6e59d] border-[#c9973f] text-[#6e1f14]' : 'bg-[#f3b3a8] border-[#6e2a23] text-[#3d1612]'}`}
                >
                  {judgeGrade}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-display font-extrabold text-[#2b211c] max-sm:leading-tight sm:truncate">
                    {isGoldenAscended && <CrownGoldIcon className="w-4 h-4 shrink-0" />}
                    <span className="sm:truncate">
                      {judgeHeadline.split(' · ')[0]}
                      {judgeHeadline.includes(' · ') && (
                        <span className="hidden sm:inline"> · {judgeHeadline.split(' · ').slice(1).join(' · ')}</span>
                      )}
                    </span>
                  </div>
                  {judgeSubtext && (
                    <div className="text-[10px] sm:text-[11px] font-mono text-[#5c4a40] max-sm:leading-tight sm:truncate">
                      {/* The rival is named in the bar above the bowl on phones */}
                      {judgeSubtext.startsWith('vs ') ? (
                        <>
                          <span className="hidden sm:inline">{judgeSubtext.split(' · ')[0]} · </span>
                          {judgeSubtext.split(' · ').slice(1).join(' · ')}
                        </>
                      ) : (
                        judgeSubtext
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {onCycleInspectZoom && (
                  <button
                    type="button"
                    onClick={onCycleInspectZoom}
                    className="plaque-btn min-h-[44px] px-2 sm:px-2.5 rounded-lg text-[11px] font-mono font-bold text-[#2b211c] inline-flex items-center gap-1 cursor-pointer focus-gold"
                    title="Cycle camera zoom"
                  >
                    <ZoomInIcon className="w-3.5 h-3.5 max-[359px]:hidden" />
                    <span>{inspectZoom.toFixed(1)}x</span>
                  </button>
                )}
                {onToggleRuler && (
                  <button
                    type="button"
                    onClick={onToggleRuler}
                    className={`min-h-[44px] px-2.5 rounded-lg border-2 text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer focus-gold ${showRuler ? 'gold-seal text-[#6e1f14]' : 'bg-[#fffaf0] border-[#c9973f] text-[#5c4a40]'}`}
                    title="Toggle caliper ruler"
                    aria-label="Toggle caliper ruler"
                  >
                    <RulerIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Caliper</span>
                  </button>
                )}
              </div>
            </div>
          )}
          <button
            type="button"
            disabled={isFlushing}
            onClick={onFlush}
            className={`cta-gold-inset w-full min-h-[54px] px-4 rounded-xl font-display font-extrabold tracking-tight text-[#231714] border-2 flex items-center justify-center gap-2 text-base sm:text-lg transition-transform select-none cursor-pointer ${isFlushing ? 'bg-[#f6e59d] border-[#594726] opacity-90 shadow-[0_3px_0_#594726]' : 'plaque-btn-coral'}`}
          >
            <WaterFlushIcon className="w-5 h-5" />
            <span className="min-w-0 truncate">
              {isFlushing
                ? 'Flushing...'
                : gameMode === 'TOURNAMENT'
                  ? 'Present to Judges (Flush)'
                  : 'Flush Down Toilet'}
            </span>
            <span className="hidden sm:inline text-[11px] bg-[#fffaf0]/55 border border-[#6e1f14]/40 px-2 py-0.5 rounded font-mono">
              Enter
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            disabled={!isPlaying}
            data-hold
            {...bindHoldPointer(onPushStart, onPushEnd, isPlaying)}
            className={`cta-gold-inset relative overflow-hidden w-full min-h-[62px] sm:min-h-[58px] px-4 rounded-xl font-display font-extrabold tracking-tight border-2 transition-transform cursor-pointer select-none touch-none flex items-center justify-between gap-3 ${isPlaying ? (isPushing ? (clampedTension >= 72 ? 'bg-[#e36c5e] border-[#452923] text-[#231714] scale-[0.99] shadow-[inset_0_2px_6px_rgba(84,26,20,0.28)]' : 'bg-[#f5b487] border-[#452923] text-[#231714] scale-[0.99] shadow-[inset_0_2px_6px_rgba(120,62,28,0.22)]') : 'plaque-btn-coral text-[#231714]') : 'bg-[#e5d9c5] border-[#a3907c] text-[#7a695c] cursor-not-allowed'}`}
          >
            <span aria-hidden="true" className="absolute left-0 bottom-0 h-2 w-full bg-[#6e1f14]/35" />
            <span
              aria-hidden="true"
              className="absolute left-0 bottom-0 h-2 w-full origin-left motion-safe:transition-transform motion-safe:duration-75"
              style={{
                transform: `scaleX(${clampedTension / 100})`,
                backgroundColor: tensionColour
              }}
            />
            <span className="flex items-center gap-2 text-[15px] sm:text-lg whitespace-nowrap min-w-0">
              <ZapIcon className={`w-5 h-5 ${isPushing ? 'fill-current' : ''}`} />
              <span>
                {isPushing
                  ? clampedTension >= 75
                    ? 'Straining — Release!'
                    : 'Pushing Poo...'
                  : 'Hold to Push Poo'}
              </span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono font-bold opacity-90 whitespace-nowrap shrink-0">
              {isPushing ? `${Math.round(clampedTension)}% strain` : 'Hold · Space'}
            </span>
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!isPlaying || lengthCm < 0.5}
              data-hold
              {...bindHoldPointer(onFartStart, onFartEnd, isPlaying && lengthCm >= 0.5)}
              className={`min-h-[52px] flex flex-col items-center justify-center px-1.5 rounded-xl font-display font-extrabold tracking-tight border-2 active:scale-[0.97] transition-transform cursor-pointer focus-gold select-none touch-none ${!isPlaying || lengthCm < 0.5 ? 'bg-[#e5d9c5] border-[#a3907c] text-[#7a695c] cursor-not-allowed' : isFarting ? 'bg-[#f6e59d] border-[#594726] text-[#4a3405] shadow-inner' : 'plaque-btn text-[#2b211c]'}`}
            >
              <div className="flex items-center gap-1 text-xs sm:text-sm whitespace-nowrap">
                <WindIcon className="w-3.5 h-3.5" />
                <span>{isFarting ? 'Venting' : 'Fart'}</span>
              </div>
              <span className="text-[10px] font-mono font-bold opacity-85 whitespace-nowrap">Hold · F</span>
            </button>
            <button
              type="button"
              disabled={!canSmack}
              onClick={onSmackBum}
              title="Risk-reward cheek slap"
              className={`min-h-[52px] flex flex-col items-center justify-center px-1.5 rounded-xl font-display font-extrabold tracking-tight border-2 active:scale-[0.97] transition-transform cursor-pointer focus-gold select-none touch-manipulation ${canSmack ? 'plaque-btn text-[#2b211c]' : 'bg-[#e5d9c5] border-[#a3907c] text-[#7a695c] cursor-not-allowed'}`}
            >
              <div className="flex items-center gap-1 text-xs sm:text-sm whitespace-nowrap">
                <HandIcon className="w-3.5 h-3.5" />
                <span>Smack</span>
              </div>
              <span className="text-[10px] font-mono font-bold text-[#4a261c] tabular-nums whitespace-nowrap">
                {canSmack
                  ? `+${smackRewardPreview}·${smackDropRiskPct}%`
                  : smackCount > 0
                    ? `+${smackBonusTotal}`
                    : '3cm+'}
              </span>
            </button>
            <button
              type="button"
              disabled={!isPlaying || lengthCm < 2}
              onClick={onSnip}
              className={`min-h-[52px] flex flex-col items-center justify-center px-1.5 rounded-xl font-display font-extrabold tracking-tight border-2 active:scale-[0.97] transition-transform cursor-pointer focus-gold select-none touch-manipulation ${!isPlaying || lengthCm < 2 ? 'bg-[#e5d9c5] border-[#a3907c] text-[#7a695c] cursor-not-allowed' : 'bg-[#f09285] hover:bg-[#f5a195] border-[#452923] text-[#231714] shadow-[0_2px_0_#452923]'}`}
            >
              <div className="flex items-center gap-1 text-xs sm:text-sm whitespace-nowrap">
                <ScissorsIcon className="w-3.5 h-3.5 rotate-90" />
                <span>Snip</span>
              </div>
              <span className="text-[10px] font-mono font-bold opacity-85 hidden sm:inline">Enter</span>
              <span className="text-[10px] font-mono font-bold opacity-85 sm:hidden">Cut</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
