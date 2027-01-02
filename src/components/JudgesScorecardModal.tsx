import React, { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, CheckIcon, MapIcon, RotateCcwIcon, Share2Icon } from 'lucide-react';
import confetti from 'canvas-confetti';
import type { JudgeId, JudgesEvaluationResult } from '../types/game';
import type { PortraitSaveStatus } from '../utils/portrait';
import { sounds, triggerHaptic } from '../utils/audio';
import { useDialogFocus } from '../utils/useDialogFocus';
import { CrownGoldIcon } from './GameIcons';

type JudgeMood = 'waiting' | 'high' | 'mid' | 'low';

interface JudgesScorecardModalProps {
  evaluation: JudgesEvaluationResult | null;
  boutPoints?: number;
  isFinalBoss: boolean;
  nextStopLabel?: string;
  onAdvanceOnWin: () => void;
  onRematchOnLoss: () => void;
  onReturnToMapOnLoss: () => void;
  onChangeLoadout?: () => void;
  portraitSync?: PortraitSaveStatus | null;
  fighterName?: string;
  fighterCardSrc?: string;
}

const JudgePortraitSvg: React.FC<{
  judgeId: JudgeId;
  mood: JudgeMood;
  reacting: boolean;
  compact?: boolean;
}> = ({ judgeId, mood, reacting, compact = false }) => {
  const isImpressed = mood === 'high';
  const isWincing = mood === 'low';
  return (
    <svg
      viewBox="0 0 96 86"
      className={`${compact ? 'w-10 h-9' : 'w-16 h-14'} sm:w-20 sm:h-[72px] mx-auto block select-none ${reacting ? 'animate-judge-react' : ''}`}
      aria-hidden="true"
    >
      <circle
        cx="48"
        cy="44"
        r="38"
        fill={judgeId === 'caliper' ? '#f7ecd2' : judgeId === 'form' ? '#fcf4ce' : '#f6e59d'}
        stroke="#4a392e"
        strokeWidth="2"
      />
      {judgeId === 'caliper' && (
        <g>
          <path d="M18 82c3-14 14-21 30-21s27 7 30 21H18z" fill="#8f261e" stroke="#2b211c" strokeWidth="2.4" />
          <path d="M44 61l4 16 4-16h-8z" fill="#e97767" stroke="#2b211c" strokeWidth="1.8" />
          <rect x="42" y="51" width="12" height="12" rx="4" fill="#f3c5a2" stroke="#2b211c" strokeWidth="2" />
          <ellipse cx="48" cy="37" rx="17" ry="18" fill="#f6cfb0" stroke="#2b211c" strokeWidth="2.4" />
          <path
            d="M31 32c1-12 10-17 19-17 9 0 16 5 17 15-4-4-10-6-18-6-7 0-14 3-18 8z"
            fill="#c7ced6"
            stroke="#2b211c"
            strokeWidth="2.2"
          />
          <circle cx="40.5" cy="36" r="2.6" fill="#2b211c" />
          <circle
            cx="55.5"
            cy="35.5"
            r="6.2"
            fill="#fffaf0"
            fillOpacity="0.65"
            stroke="#b45309"
            strokeWidth="2.2"
          />
          <circle cx="55.5" cy="35.5" r="2.5" fill="#2b211c" />
          <path d="M61.5 38l3 14" stroke="#b45309" strokeWidth="1.5" strokeDasharray="2 2" />
          <path
            d={
              isImpressed
                ? 'M35 29l10-2M51 27l10 2'
                : isWincing
                  ? 'M35 31l10-3M51 28l10 3'
                  : 'M35 29h10M51 29h10'
            }
            stroke="#2b211c"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M35 45c3-4 9-4 13-1 4-3 10-3 13 1-3 5-9 5-13 2-4 3-10 3-13-2z"
            fill="#b8c0c8"
            stroke="#2b211c"
            strokeWidth="2"
          />
          {isImpressed ? (
            <path
              d="M43 50c3 3 7 3 10 0"
              stroke="#2b211c"
              strokeWidth="2.2"
              fill="none"
              strokeLinecap="round"
            />
          ) : isWincing ? (
            <path
              d="M43 51c3-2 7-2 10 0"
              stroke="#2b211c"
              strokeWidth="2.2"
              fill="none"
              strokeLinecap="round"
            />
          ) : (
            <line x1="44" y1="50" x2="52" y2="50" stroke="#2b211c" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </g>
      )}
      {judgeId === 'form' && (
        <g>
          <path d="M19 82c3-14 14-21 29-21s26 7 29 21H19z" fill="#a97c2f" stroke="#2b211c" strokeWidth="2.4" />
          <path d="M36 61c5 7 19 7 24 0l-5 12h-14l-5-12z" fill="#e97767" stroke="#2b211c" strokeWidth="2" />
          <rect x="43" y="51" width="10" height="11" rx="4" fill="#f7d5be" stroke="#2b211c" strokeWidth="2" />
          <ellipse cx="48" cy="18" rx="13" ry="11" fill="#8a5a2b" stroke="#2b211c" strokeWidth="2.2" />
          <ellipse cx="48" cy="37" rx="16" ry="17" fill="#fae0cc" stroke="#2b211c" strokeWidth="2.4" />
          <path
            d="M32 32c2-11 9-15 16-15s14 4 16 15c-4-5-10-7-16-7s-12 2-16 7z"
            fill="#a97c2f"
            stroke="#2b211c"
            strokeWidth="2.2"
          />
          <circle cx="31" cy="42" r="2.8" fill="#fffaf0" stroke="#2b211c" strokeWidth="1.5" />
          <circle cx="65" cy="42" r="2.8" fill="#fffaf0" stroke="#2b211c" strokeWidth="1.5" />
          <path
            d="M33 34l11 2-2 6h-8l-1-8zM63 34l-11 2 2 6h8l1-8z"
            fill="#fffdf8"
            fillOpacity="0.85"
            stroke="#2b211c"
            strokeWidth="2.1"
          />
          <line x1="44" y1="36" x2="52" y2="36" stroke="#2b211c" strokeWidth="2" />
          <circle cx="39" cy="38" r="2.2" fill="#2b211c" />
          <circle cx="57" cy="38" r="2.2" fill="#2b211c" />
          {isImpressed ? (
            <path d="M43 47c3 4 7 4 10 0z" fill="#d96152" stroke="#2b211c" strokeWidth="1.9" />
          ) : isWincing ? (
            <ellipse cx="48" cy="48" rx="3.2" ry="3.8" fill="#5c231c" stroke="#2b211c" strokeWidth="1.8" />
          ) : (
            <path d="M44 48h8" stroke="#b4473a" strokeWidth="2.4" strokeLinecap="round" />
          )}
        </g>
      )}
      {judgeId === 'nerve' && (
        <g>
          <path d="M17 82c3-14 14-21 31-21s28 7 31 21H17z" fill="#eab308" stroke="#2b211c" strokeWidth="2.4" />
          <line x1="48" y1="61" x2="48" y2="82" stroke="#2b211c" strokeWidth="2.2" />
          <rect x="42" y="51" width="12" height="11" rx="4" fill="#e6ac82" stroke="#2b211c" strokeWidth="2" />
          <ellipse cx="48" cy="38" rx="17" ry="17.5" fill="#ecc098" stroke="#2b211c" strokeWidth="2.4" />
          <path
            d="M31 32c1-11 9-16 17-16 9 0 16 5 17 16H31z"
            fill="#e97767"
            stroke="#2b211c"
            strokeWidth="2.3"
          />
          <path d="M62 29h12c2 0 3 4-1 4H61" fill="#c94c3e" stroke="#2b211c" strokeWidth="2" />
          <path d="M31 34v10M65 34v10" stroke="#4a3122" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="41" cy="37" r="3" fill="#2b211c" />
          <circle cx="55" cy="37" r="3" fill="#2b211c" />
          <circle cx="42" cy="36" r="1" fill="#ffffff" />
          <circle cx="56" cy="36" r="1" fill="#ffffff" />
          <path
            d={isImpressed ? 'M36 30l9-2M51 28l9 2' : 'M36 31h9M51 31h9'}
            stroke="#2b211c"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {isImpressed ? (
            <path d="M39 45c5 7 13 7 18 0H39z" fill="#ffffff" stroke="#2b211c" strokeWidth="2" />
          ) : isWincing ? (
            <path
              d="M41 49c4-4 10-4 14 0"
              stroke="#2b211c"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M41 46c4 3 10 3 14 0"
              stroke="#2b211c"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          )}
        </g>
      )}
    </svg>
  );
};
const AlienPortrait: React.FC<{
  variant: number;
  mood: JudgeMood;
  reacting: boolean;
  compact?: boolean;
}> = ({ variant, mood, reacting, compact = false }) => {
  const i = ['#8bc462', '#7dd3a8', '#b8a2e8'][variant % 3];
  const F = ['#4d7c0f', '#0f766e', '#6d28d9'][variant % 3];
  const I = variant === 1 ? [38, 48, 58] : variant === 2 ? [48] : [40, 56];
  return (
    <svg
      viewBox="0 0 96 86"
      className={`alien-portrait-glow ${compact ? 'w-10 h-9' : 'w-16 h-14'} sm:w-20 sm:h-[72px] mx-auto block select-none ${reacting ? 'animate-judge-react' : ''}`}
      aria-hidden="true"
    >
      <circle cx="48" cy="44" r="38" fill="#1c2b1a" stroke="#a3e635" strokeWidth="2" />
      <path d="M18 82c3-14 14-21 30-21s27 7 30 21H18z" fill={F} stroke="#2b211c" strokeWidth="2.4" />
      <path
        d={
          variant === 0
            ? 'M40 18c-3-7-8-9-12-10M56 18c3-7 8-9 12-10'
            : variant === 1
              ? 'M48 16V5'
              : 'M38 19c-5-5-11-5-15-3M58 19c5-5 11-5 15-3'
        }
        stroke={i}
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx={variant === 1 ? 48 : 28} cy={variant === 1 ? 5 : 8} r="3" fill="#a3e635" />
      {variant !== 1 && <circle cx="68" cy="8" r="3" fill="#a3e635" />}
      <ellipse cx="48" cy="38" rx="17" ry="19" fill={i} stroke="#2b211c" strokeWidth="2.4" />
      <g transform={`rotate(${[-7, 5, -12][variant % 3]} 48 40)`}>
        <rect
          x="36"
          y="27"
          width="24"
          height="19"
          rx="5"
          fill="#f7d5b9"
          fillOpacity="0.92"
          stroke="#5c4230"
          strokeWidth="1.6"
        />
        {I.map((e) => (
          <circle key={e} cx={e} cy="35" r="2.6" fill="#1c1917" />
        ))}
        <path
          d={mood === 'high' ? 'M41 42c4 3 10 3 14 0' : mood === 'low' ? 'M41 44c4-3 10-3 14 0' : 'M42 43h12'}
          stroke="#b91c1c"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <circle cx="36" cy="52" r="2" fill={F} opacity="0.6" />
      <circle cx="60" cy="54" r="2.6" fill={F} opacity="0.6" />
    </svg>
  );
};
export const JudgesScorecardModal: React.FC<JudgesScorecardModalProps> = ({
  evaluation,
  boutPoints = 0,
  isFinalBoss,
  nextStopLabel,
  onAdvanceOnWin,
  onRematchOnLoss,
  onReturnToMapOnLoss,
  onChangeLoadout,
  portraitSync = null,
  fighterName,
  fighterCardSrc
}) => {
  const [revealStage, setRevealStage] = useState(0);
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle');
  const revealTimersRef = useRef<number[]>([]);
  const verdictPlayedRef = useRef(false);
  const celebratedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const totalRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, !!evaluation);
  useEffect(() => {
    if (!evaluation) return;
    setRevealStage(0);
    verdictPlayedRef.current = false;
    celebratedRef.current = false;
    const timers: number[] = [];
    revealTimersRef.current = timers;
    sounds.playJudgeReact();
    triggerHaptic([18]);
    let delay = 480;
    evaluation.judges.forEach((judge, index) => {
      timers.push(
        window.setTimeout(() => {
          setRevealStage(index + 1);
          sounds.playJudgeCardLift(index, judge.score);
          triggerHaptic([24]);
        }, delay)
      );
      delay += judge.isGuest ? 350 : 500;
    });
    timers.push(
      window.setTimeout(() => {
        setRevealStage(evaluation.judges.length + 1);
        if (!verdictPlayedRef.current) {
          verdictPlayedRef.current = true;
          sounds.playJudgeVerdict(evaluation.won, evaluation.isPerfect);
          triggerHaptic(evaluation.won ? [40, 25, 80] : [60, 40, 60]);
        }
      }, delay)
    );
    timers.push(
      window.setTimeout(() => {
        setRevealStage(evaluation.judges.length + 2);
        if (evaluation.won && !celebratedRef.current) {
          celebratedRef.current = true;
          if (evaluation.isPerfect) {
            sounds.playTranscendentChoir();
          } else {
            sounds.playFanfare();
          }
          try {
            confetti({
              particleCount: evaluation.isPerfect ? 130 : 75,
              spread: 75,
              origin: {
                y: 0.6
              }
            });
          } catch {}
        }
      }, delay + 370)
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [evaluation]);
  // If the card is still too tall for the screen, bring the total up above the buttons
  const allRevealed = !!evaluation && revealStage >= evaluation.judges.length + 2;
  useEffect(() => {
    const scroller = scrollerRef.current;
    const total = totalRef.current;
    const bar = actionsRef.current;
    if (!allRevealed || !scroller || !total || !bar) return;
    const barTop =
      scroller.clientHeight -
      parseFloat(getComputedStyle(scroller).paddingBottom) -
      parseFloat(getComputedStyle(bar).bottom) -
      bar.offsetHeight;
    const hidden = total.getBoundingClientRect().bottom + 8 - barTop;
    if (hidden <= 0) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollBy({ top: hidden, behavior: calm ? 'auto' : 'smooth' });
  }, [allRevealed]);
  if (!evaluation) return null;
  const { judges, totalScore, maxTotal, winThreshold, won, isPerfect } = evaluation;
  const totalRevealed = revealStage >= judges.length + 1;
  const revealDone = revealStage >= judges.length + 2;
  const isCrowded = judges.length > 3;
  const handleSkipReveal = () => {
    if (revealDone) return;
    revealTimersRef.current.forEach((id) => window.clearTimeout(id));
    revealTimersRef.current = [];
    setRevealStage(judges.length + 2);
    if (!verdictPlayedRef.current) {
      verdictPlayedRef.current = true;
      sounds.playJudgeVerdict(won, isPerfect);
      triggerHaptic(won ? [40, 25, 80] : [60, 40, 60]);
    }
    if (won && !celebratedRef.current) {
      celebratedRef.current = true;
      if (isPerfect) {
        sounds.playTranscendentChoir();
      } else {
        sounds.playFanfare();
      }
      try {
        confetti({
          particleCount: isPerfect ? 130 : 75,
          spread: 75,
          origin: {
            y: 0.6
          }
        });
      } catch {}
    }
  };
  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `My Second Asshole — ${totalScore}/${maxTotal} judges · ${evaluation.playerLengthCm.toFixed(1)}cm · ${Math.round(evaluation.playerWeightGrams)}g · vs ${evaluation.opponentName} · ${won ? 'Bout Victory' : 'Bout Lost'}`;
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'My Second Asshole',
          text,
          url
        });
        return;
      }
      throw Error('no share');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareState('copied');
        window.setTimeout(() => setShareState('idle'), 2200);
      } catch {}
    }
  };
  const isNgxBout = !!evaluation.goldenBowl || judges.some((e) => e.isGuest);
  return (
    <div
      ref={scrollerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Judges scorecard"
      className="fixed inset-0 z-55 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-[#2b211c]/80 overflow-y-auto overscroll-contain"
      style={{
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))'
      }}
    >
      <style>
        {
          "\n        .msa-trophy-frame::after {\n          content: \"\"; position: absolute; inset: 0; border-radius: inherit;\n          pointer-events: none; z-index: 30;\n          background-image:\n            url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E\"),\n            url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E\"),\n            url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E\"),\n            url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Crect x='2.6' y='2.6' width='6.8' height='6.8' transform='rotate(45 6 6)' fill='%23c9973f' stroke='%236e1f14' stroke-width='1.4'/%3E%3C/svg%3E\");\n          background-size: 12px 12px; background-repeat: no-repeat;\n          background-position: center 3px, center calc(100% - 3px), 3px center, calc(100% - 3px) center;\n        }\n        .msa-foil-total {\n          font-size: clamp(40px, 10vw, 64px);\n          color: #b8860b;\n          background-image: linear-gradient(100deg, #8a5a10 0%, #c9973f 28%, #fcf4ce 48%, #f6e59d 55%, #c9973f 74%, #8a5a10 100%);\n          background-size: 220% 100%; background-position: 110% 0;\n          -webkit-background-clip: text; background-clip: text;\n          -webkit-text-fill-color: transparent;\n          animation: msaFoilSweep 600ms ease-out 1;\n        }\n        @keyframes msaFoilSweep { from { background-position: 110% 0; } to { background-position: -60% 0; } }\n        @media (prefers-reduced-motion: reduce) { .msa-foil-total { animation: none; background-position: 50% 0; } }\n      "
        }
      </style>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`scorecard card-frame msa-trophy-frame max-w-xl w-full ${isCrowded ? 'p-5 space-y-2.5' : 'p-6 space-y-4'} sm:p-7 sm:space-y-4 my-auto text-[#2b211c] animate-panel-pop outline-none`}
        onClick={handleSkipReveal}
        title={revealDone ? undefined : 'Tap to skip reveal'}
      >
        <div className={`text-center space-y-1 border-b-2 border-[#c9973f] ${isCrowded ? 'pb-1.5' : 'pb-2.5'}`}>
          <div
            className={`scorecard-bench flex items-center justify-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-[#8f3828] ${isCrowded ? 'hidden sm:flex' : ''}`}
          >
            <span aria-hidden="true" className="text-[#c9973f]">
              ◆
            </span>
            <span>{isFinalBoss ? 'Royal Throne Championship Panel' : 'Sanctioned Judges’ Bench'}</span>
            <span aria-hidden="true" className="text-[#c9973f]">
              ◆
            </span>
            {isNgxBout && (
              <span className="gold-seal rounded-full px-2 py-0.5 text-[10px] font-black tracking-wider">
                ◆ NGX
              </span>
            )}
          </div>
          {fighterCardSrc && (
            <div className="scorecard-fighter flex flex-col items-center gap-1 pb-1">
              <img
                src={fighterCardSrc}
                alt={fighterName ?? ''}
                width={512}
                height={512}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                draggable={false}
                className="card-frame-sm w-16 h-16 sm:w-20 sm:h-20 object-cover shrink-0"
              />
              {fighterName && <div className="name-treatment text-sm max-w-full truncate">{fighterName}</div>}
            </div>
          )}
          <h2 className={`${isCrowded ? 'text-lg' : 'text-2xl'} sm:text-3xl name-treatment leading-tight`}>
            {revealStage === 0
              ? 'Judges Reviewing Specimen...'
              : revealStage < judges.length + 1
                ? 'Official Scorecards'
                : isPerfect
                  ? `PERFECT ${maxTotal} / ${maxTotal}!`
                  : won
                    ? 'Bout Victory!'
                    : 'Bout Lost'}
          </h2>
          <p
            className={`${isCrowded ? 'text-[10.5px] truncate sm:whitespace-normal' : 'text-xs'} font-mono text-[#5c4a40] tabular-nums`}
          >
            {'Your Log: '}
            <strong className="text-[#2b211c]">
              {evaluation.playerLengthCm.toFixed(1)}
              {' cm'}
            </strong>
            {' ·'} {Math.round(evaluation.playerWeightGrams)}
            {'g · '}
            {evaluation.playerQualityScore}% qual{' · '}
            {'vs '}
            {evaluation.opponentName}
            {' ('}
            {evaluation.opponentLengthCm.toFixed(1)}
            {' cm'}
            {evaluation.opponentStatus === 'snapped' ? ' snapped' : ''})
          </p>
          {judges.some((e) => e.isGuest) && (
            <p
              className={`inline-flex items-center gap-1.5 rounded-full bg-[#16240f] border border-[#84cc16] ${isCrowded ? 'px-2.5 py-0.5 text-[9px]' : 'px-3 py-1 text-[10px]'} font-mono font-black tracking-wider text-[#d9f99d] shadow-[0_0_14px_rgba(163,230,53,0.35)]`}
            >
              ◆ ALIEN GUEST JUDGES SEATED
            </p>
          )}
        </div>
        <div
          className={`grid ${isCrowded ? 'gap-1.5' : 'gap-2'} sm:gap-3 items-stretch ${judges.length <= 3 ? 'grid-cols-3' : judges.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : judges.length === 5 ? 'grid-cols-6' : 'grid-cols-3 sm:grid-cols-6'}`}
        >
          {judges.map((e, idx) => {
            const cardLifted = revealStage >= idx + 1;
            const mood = cardLifted ? (e.score >= 8 ? 'high' : e.score >= 5 ? 'mid' : 'low') : 'waiting';
            return (
              <div
                key={e.judgeId}
                className={`rounded-2xl border-2 ${isCrowded ? 'p-1.5 gap-1' : 'p-2 gap-2'} sm:p-3 sm:gap-2 flex flex-col justify-between items-center text-center shadow-xs min-w-0 ${judges.length === 5 ? `col-span-2 ${idx === 3 ? 'col-start-2' : ''}` : ''} ${e.isGuest ? 'alien-guest-card' : 'bg-[#fffaf0] border-[#c9973f]'}`}
              >
                <div className="scorecard-judge w-full space-y-1">
                  {e.isGuest ? (
                    <AlienPortrait
                      variant={e.alienVariant ?? 0}
                      mood={mood}
                      reacting={revealStage === 0}
                      compact={isCrowded}
                    />
                  ) : (
                    <JudgePortraitSvg
                      judgeId={e.judgeId}
                      mood={mood}
                      reacting={revealStage === 0}
                      compact={isCrowded}
                    />
                  )}
                  <div
                    className={`${isCrowded ? 'text-[11px]' : 'text-[clamp(10px,2.85vw,12px)]'} sm:text-sm font-display font-bold leading-tight truncate ${e.isGuest ? 'alien-glyphs text-[#2b211c]' : 'text-[#2b211c]'}`}
                  >
                    {e.name}
                  </div>
                  <div
                    className={`text-[clamp(8.5px,2.55vw,10px)] sm:text-[10px] font-mono font-bold uppercase tracking-tight truncate ${isCrowded ? 'hidden sm:block' : ''} ${e.isGuest ? 'text-[#3f6212]' : 'text-[#6e5849]'}`}
                  >
                    {e.title}
                  </div>
                </div>
                <div
                  className={`scorecard-slot w-full flex flex-col items-center justify-center ${isCrowded ? 'min-h-[60px]' : 'min-h-[96px]'} sm:min-h-[112px`}
                >
                  {cardLifted ? (
                    <div className="animate-judge-card-lift flex flex-col items-center">
                      <div
                        className={`scorecard-score ${isCrowded ? 'w-12 h-12' : 'w-[72px] h-[72px]'} sm:w-20 sm:h-20 rounded-full border-[2.5px] flex items-center justify-center relative ${e.score === 10 ? (e.isGuest ? 'border-[#65a30d] text-[#2b211c] shadow-[0_0_20px_rgba(163,230,53,0.9),0_4px_0_rgba(74,46,32,0.35)]' : 'border-[#a97c2f] text-[#6e1f14] shadow-[0_0_16px_rgba(217,164,56,0.65),0_4px_0_rgba(74,46,32,0.35)]') : e.score >= 8 ? 'border-[#c9973f] text-[#6e1f14] shadow-[0_4px_0_rgba(74,46,32,0.3)]' : 'border-[#c9973f] text-[#2b211c] shadow-[0_4px_0_rgba(74,46,32,0.3)]'}`}
                        style={{
                          background:
                            e.score === 10
                              ? 'radial-gradient(circle at 35% 30%, #fcf4ce 0%, #f6e59d 45%, #d9ab55 100%)'
                              : e.score >= 8
                                ? 'radial-gradient(circle at 35% 30%, #fffaf0 0%, #f6e59d 70%, #ecd9b4 100%)'
                                : 'radial-gradient(circle at 35% 30%, #ffffff 0%, #fffaf0 60%, #f1e4ce 100%)',
                          boxShadow:
                            e.score === 10 && e.isGuest
                              ? 'inset 0 0 0 3px #fffaf0, inset 0 0 0 5px #c9973f, 0 0 20px rgba(163,230,53,0.9), 0 4px 0 rgba(74,46,32,0.35)'
                              : e.score === 10
                                ? 'inset 0 0 0 3px #fffaf0, inset 0 0 0 5px #c0392b, 0 0 16px rgba(217,164,56,0.65), 0 4px 0 rgba(74,46,32,0.3)'
                                : 'inset 0 0 0 3px #fffaf0, inset 0 0 0 5px #c0392b, 0 4px 0 rgba(74,46,32,0.3)'
                        }}
                      >
                        <span
                          className={`${e.isGuest ? `alien-glyphs ${isCrowded ? 'text-base' : 'text-2xl'} sm:text-2xl` : `${isCrowded ? 'text-2xl' : 'text-4xl'} sm:text-[40px]`} font-mono font-black leading-none tabular-nums ${e.isGuest && e.score === 10 ? 'text-[#4d7c0f] drop-shadow-[0_0_10px_rgba(163,230,53,0.95)]' : ''}`}
                        >
                          {e.isGuest ? e.glyphScore : e.score}
                        </span>
                      </div>
                      <div
                        className={`${e.isGuest ? 'alien-glyphs text-[9px]' : 'text-[10px]'} font-mono font-bold mt-1.5 tabular-nums whitespace-nowrap ${e.isGuest ? 'text-[#3f6212]' : 'text-[#8f3828]'}`}
                      >
                        {e.isGuest
                          ? e.score === 10
                            ? '👑 ✦ PERFECT ✦'
                            : `${e.glyphScore}·${e.score}/10`
                          : e.score === 10
                            ? '◆ PERFECT ◆'
                            : '/ 10'}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <div
                        className={`scorecard-score ${isCrowded ? 'w-12 h-12' : 'w-[72px] h-[72px]'} sm:w-20 sm:h-20 rounded-full border-2 border-dashed ${e.isGuest ? 'border-[#65a30d] bg-[#f7ecd2]' : 'border-[#c9973f] bg-[#f7ecd2]'} flex items-center justify-center px-1`}
                      >
                        <span
                          className={`text-[11px] font-display font-bold text-center leading-tight ${e.isGuest ? 'text-[#3f6212]' : 'text-[#7c6556]'}`}
                        >
                          {revealStage === 0 ? 'Judging...' : 'Ready'}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono font-bold mt-1.5 opacity-0" aria-hidden="true">
                        / 10
                      </div>
                    </div>
                  )}
                </div>
                <div
                  className={`w-full ${isCrowded ? 'min-h-[22px]' : 'min-h-[28px]'} flex flex-col justify-center`}
                >
                  {cardLifted ? (
                    <>
                      <div
                        className={`${isCrowded ? 'text-[9.5px]' : 'text-[10.5px]'} font-display font-bold leading-tight ${isCrowded ? 'truncate' : 'sm:truncate'} ${e.isGuest ? 'text-[#3f6212]' : 'text-[#a84234]'}`}
                      >
                        “{e.reactionLine}”
                      </div>
                      <div
                        className={`${isCrowded ? 'text-[9px]' : 'text-[9.5px]'} font-mono leading-tight ${isCrowded ? 'truncate' : 'sm:truncate'} mt-0.5 ${e.isGuest ? 'text-[#4a3931]' : 'text-[#5c4a40]'}`}
                      >
                        {e.breakdownNote.split(' vs ')[0]}
                        {e.breakdownNote.includes(' vs ') && (
                          <span className="hidden sm:inline"> vs {e.breakdownNote.split(' vs ')[1]}</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`${isCrowded ? 'text-[9px]' : 'text-[10px]'} font-mono truncate ${e.isGuest ? 'text-[#3f6212]' : 'text-[#7c6556]'}`}
                    >
                      {e.criterion}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div
          ref={totalRef}
          className={`scorecard-total rounded-2xl border-2 ${isCrowded ? 'px-3 py-2' : 'px-4 py-3'} transition-colors ${totalRevealed ? (isPerfect ? 'border-[#a97c2f] animate-judge-total-pop' : won ? 'border-[#c9973f] animate-judge-total-pop' : 'border-[#c0392b] animate-judge-total-pop') : 'bg-[#f7ecd2] border-[#c9973f]'}`}
          style={{
            background: totalRevealed
              ? isPerfect
                ? 'linear-gradient(180deg, #fcf4ce 0%, #f6e59d 60%, #ecd9b4 100%)'
                : 'linear-gradient(180deg, #fffaf0 0%, #f7ecd2 65%, #f1e4ce 100%)'
              : undefined,
            boxShadow: 'inset 0 0 0 3px #c0392b, inset 0 0 0 5px #fffaf0, 0 4px 0 rgba(74,46,32,0.22)'
          }}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#5c4a40]">
                Cumulative Olympic Total
              </div>
              <div className="text-xs font-mono font-semibold text-[#4a3931] tabular-nums mt-0.5">
                {'Pass Mark: '}
                <strong>
                  {winThreshold}
                  {' / '}
                  {maxTotal}
                </strong>
              </div>
              {totalRevealed && evaluation.shortMeasure > 0 && (
                <div className="text-xs font-mono font-bold text-[#a93226] tabular-nums mt-0.5">
                  {`Short measure: −${evaluation.shortMeasure}`}
                  <span className="hidden sm:inline">
                    {` (${(evaluation.opponentLengthCm - evaluation.playerLengthCm).toFixed(1)} cm behind)`}
                  </span>
                </div>
              )}
            </div>
            <div className="text-right tabular-nums">
              {totalRevealed ? (
                <div className="flex items-baseline gap-1.5">
                  {isPerfect && <CrownGoldIcon className="w-7 h-7 self-center mr-0.5" />}
                  <span className="msa-foil-total font-mono font-black leading-none tabular-nums">
                    {totalScore}
                  </span>
                  <span className="text-base sm:text-lg font-mono font-bold text-[#8f3828] tabular-nums">
                    {'/ '}
                    {maxTotal}
                  </span>
                </div>
              ) : (
                <div className="text-xl font-mono font-bold text-[#7c6556]">
                  {'— / '}
                  {maxTotal}
                </div>
              )}
            </div>
          </div>
          {evaluation.goldenBowl && totalRevealed && (
            <div
              className={`golden-banner ${isCrowded ? 'mt-2 px-2 py-1 text-[11px]' : 'mt-2.5 px-3 py-1.5 text-xs'} rounded-lg border border-[#a88227] text-center font-mono font-black tracking-wide text-[#5c4206]`}
            >
              ◆ GOLDEN BOWL +10%
              {boutPoints > 0 ? ` · +${(boutPoints - Math.round(boutPoints / 1.1)).toLocaleString()} pts` : ''}
            </div>
          )}
          {revealDone && (
            <div
              className={`${isCrowded ? 'mt-2 pt-2' : 'mt-2.5 pt-2.5'} border-t border-[#2b211c]/15 flex items-center justify-between gap-2 flex-wrap`}
            >
              <div
                className={`${isCrowded ? 'text-[13px] leading-snug' : 'text-sm'} font-display font-bold text-[#2b211c] min-w-0 flex-1 break-words`}
              >
                {won
                  ? isFinalBoss
                    ? 'You dethroned Sir FlusheLot and won the Championship!'
                    : `Cleared! Next stop${nextStopLabel ? `: ${nextStopLabel}` : ' unlocked on the map'}.`
                  : `Fell ${winThreshold - totalScore} pt${winThreshold - totalScore === 1 ? '' : 's'} short of ${winThreshold}/${maxTotal} — stall blocked.`}
              </div>
            </div>
          )}
        </div>
        {revealDone && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p role="status" className="text-[11px] font-mono font-bold text-[#5c4a40] min-w-0">
              {portraitSync === 'saving' && 'Saving to Portrait…'}
              {portraitSync === 'saved' && '✓ Saved to your Portrait record'}
              {portraitSync === 'signed-out' && (
                <>
                  {'Not saved — '}
                  <a
                    href="https://thefineline.io/portrait"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="underline text-[#8f3828] inline-flex items-center min-h-[44px] rounded-md focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                  >
                    sign in on Portrait
                  </a>
                  {" to keep records; this card won't repost"}
                  {won ? ', but the win is queued for the next save' : ''}
                </>
              )}
              {portraitSync === 'error' &&
                `Couldn't save to Portrait — this card won't repost next bout${won ? ', but the win is queued for the next save' : ''}`}
            </p>
            <button
              type="button"
              onClick={handleShare}
              className="plaque-btn min-h-[44px] px-3.5 rounded-xl font-display font-bold text-sm text-[#2b211c] inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
            >
              {shareState === 'copied' ? <CheckIcon className="w-4 h-4" /> : <Share2Icon className="w-4 h-4" />}
              <span>{shareState === 'copied' ? 'Copied' : 'Share scorecard'}</span>
            </button>
          </div>
        )}
        {revealDone && (
          <div
            ref={actionsRef}
            className="scorecard-actions sticky z-10 flex flex-col sm:flex-row items-stretch gap-2.5 animate-panel-pop rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] p-2 shadow-[inset_0_3px_0_#c0392b,0_-6px_20px_rgba(74,46,32,0.22)]"
            style={{
              bottom: 'max(0.5rem, env(safe-area-inset-bottom))'
            }}
          >
            {won ? (
              <>
                <button
                  type="button"
                  onClick={onAdvanceOnWin}
                  className="plaque-btn-coral flex-1 min-h-[50px] px-5 rounded-xl font-display font-bold text-base sm:text-lg text-[#231714] flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <span className="min-w-0 truncate">
                    {isFinalBoss ? 'Claim Championship Trophy' : 'NEXT MATCH'}
                  </span>
                  <ArrowRightIcon className="w-5 h-5 shrink-0" />
                </button>
                {onChangeLoadout && (
                  <button
                    type="button"
                    onClick={onChangeLoadout}
                    className="plaque-btn min-h-[50px] px-4 rounded-xl font-display font-bold text-sm text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                  >
                    CHANGE LOADOUT
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onRematchOnLoss}
                  className="plaque-btn-coral flex-1 min-h-[50px] px-5 rounded-xl font-display font-bold text-base text-[#231714] flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <RotateCcwIcon className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 truncate">
                    {'Rematch '}
                    {evaluation.opponentName}
                  </span>
                </button>
                <div className="flex gap-2.5 sm:contents">
                {onChangeLoadout && (
                  <button
                    type="button"
                    onClick={onChangeLoadout}
                    className="plaque-btn flex-1 sm:flex-none min-h-[50px] px-2 sm:px-4 rounded-xl font-display font-bold text-sm text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                  >
                    CHANGE LOADOUT
                  </button>
                )}
                <button
                  type="button"
                  onClick={onReturnToMapOnLoss}
                  className="plaque-btn flex-1 sm:flex-none min-h-[50px] px-2 sm:px-4 rounded-xl font-display font-bold text-sm text-[#2b211c] flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <MapIcon className="w-4 h-4 shrink-0" />
                  <span>Food Court Map</span>
                </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
