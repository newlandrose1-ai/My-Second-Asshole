import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, Check, Map as MapIcon, RotateCcw, Share2 } from 'lucide-react';
import { JudgeId, JudgesEvaluationResult } from '../types/game';
import { sounds, triggerHaptic } from '../utils/audio';
import { PORTRAIT_URL, PortraitSync } from '../utils/portrait';
import { useDialogFocus } from '../utils/useDialogFocus';
import { CrownGoldIcon } from './GameIcons';

interface JudgesScorecardModalProps {
  evaluation: JudgesEvaluationResult | null;
  isFinalBoss: boolean;
  nextStopLabel?: string;
  onAdvanceOnWin: () => void;
  onRematchOnLoss: () => void;
  onReturnToMapOnLoss: () => void;
  onChangeLoadout?: () => void;
  fighterName?: string;
  fighterCardSrc?: string;
  /** What the bout scored. The gold bowl line works its share out from this. */
  boutPoints?: number;
  /** How saving this bout to the player's Portrait is going */
  portraitSync?: PortraitSync | null;
}

type JudgeMood = 'waiting' | 'high' | 'mid' | 'low';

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
      className={`${compact ? 'w-10 h-9' : 'w-16 h-14'} sm:w-20 sm:h-[72px] mx-auto block select-none ${
        reacting ? 'animate-judge-react' : ''
      }`}
      aria-hidden="true"
    >
      {/* Subtle Arena Backdrop Aura */}
      <circle
        cx="48"
        cy="44"
        r="38"
        fill={
          judgeId === 'caliper'
            ? '#f7ecd2'
            : judgeId === 'form'
            ? '#fcf4ce'
            : '#f6e59d'
        }
        stroke="#4a392e"
        strokeWidth="2"
      />

      {judgeId === 'caliper' && (
        <g>
          {/* Mint Blazer Shoulders */}
          <path
            d="M18 82c3-14 14-21 30-21s27 7 30 21H18z"
            fill="#8f261e"
            stroke="#2b211c"
            strokeWidth="2.4"
          />
          {/* Tie */}
          <path d="M44 61l4 16 4-16h-8z" fill="#e97767" stroke="#2b211c" strokeWidth="1.8" />
          {/* Neck & Head */}
          <rect x="42" y="51" width="12" height="12" rx="4" fill="#f3c5a2" stroke="#2b211c" strokeWidth="2" />
          <ellipse cx="48" cy="37" rx="17" ry="18" fill="#f6cfb0" stroke="#2b211c" strokeWidth="2.4" />
          {/* Silver Comb-over Hair */}
          <path
            d="M31 32c1-12 10-17 19-17 9 0 16 5 17 15-4-4-10-6-18-6-7 0-14 3-18 8z"
            fill="#c7ced6"
            stroke="#2b211c"
            strokeWidth="2.2"
          />
          {/* Left Eye + Right Monocle */}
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
          {/* Stern/Impressed Brows */}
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
          {/* Bushy Walrus Mustache */}
          <path
            d="M35 45c3-4 9-4 13-1 4-3 10-3 13 1-3 5-9 5-13 2-4 3-10 3-13-2z"
            fill="#b8c0c8"
            stroke="#2b211c"
            strokeWidth="2"
          />
          {/* Mouth */}
          {isImpressed ? (
            <path d="M43 50c3 3 7 3 10 0" stroke="#2b211c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          ) : isWincing ? (
            <path d="M43 51c3-2 7-2 10 0" stroke="#2b211c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          ) : (
            <line x1="44" y1="50" x2="52" y2="50" stroke="#2b211c" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </g>
      )}

      {judgeId === 'form' && (
        <g>
          {/* Lavender Collar + Coral Scarf */}
          <path
            d="M19 82c3-14 14-21 29-21s26 7 29 21H19z"
            fill="#a97c2f"
            stroke="#2b211c"
            strokeWidth="2.4"
          />
          <path
            d="M36 61c5 7 19 7 24 0l-5 12h-14l-5-12z"
            fill="#e97767"
            stroke="#2b211c"
            strokeWidth="2"
          />
          {/* Neck & Head */}
          <rect x="43" y="51" width="10" height="11" rx="4" fill="#f7d5be" stroke="#2b211c" strokeWidth="2" />
          {/* Tall Lavender Beehive Updo */}
          <ellipse cx="48" cy="18" rx="13" ry="11" fill="#8a5a2b" stroke="#2b211c" strokeWidth="2.2" />
          <ellipse cx="48" cy="37" rx="16" ry="17" fill="#fae0cc" stroke="#2b211c" strokeWidth="2.4" />
          <path
            d="M32 32c2-11 9-15 16-15s14 4 16 15c-4-5-10-7-16-7s-12 2-16 7z"
            fill="#a97c2f"
            stroke="#2b211c"
            strokeWidth="2.2"
          />
          {/* Pearl Earrings */}
          <circle cx="31" cy="42" r="2.8" fill="#fffaf0" stroke="#2b211c" strokeWidth="1.5" />
          <circle cx="65" cy="42" r="2.8" fill="#fffaf0" stroke="#2b211c" strokeWidth="1.5" />
          {/* Cat-Eye Glasses */}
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
          {/* Expressive Critic Mouth */}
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
          {/* Butter Track Jacket */}
          <path
            d="M17 82c3-14 14-21 31-21s28 7 31 21H17z"
            fill="#eab308"
            stroke="#2b211c"
            strokeWidth="2.4"
          />
          <line x1="48" y1="61" x2="48" y2="82" stroke="#2b211c" strokeWidth="2.2" />
          {/* Head */}
          <rect x="42" y="51" width="12" height="11" rx="4" fill="#e6ac82" stroke="#2b211c" strokeWidth="2" />
          <ellipse cx="48" cy="38" rx="17" ry="17.5" fill="#ecc098" stroke="#2b211c" strokeWidth="2.4" />
          {/* Backwards Coral Cap */}
          <path
            d="M31 32c1-11 9-16 17-16 9 0 16 5 17 16H31z"
            fill="#e97767"
            stroke="#2b211c"
            strokeWidth="2.3"
          />
          <path d="M62 29h12c2 0 3 4-1 4H61" fill="#c94c3e" stroke="#2b211c" strokeWidth="2" />
          {/* Thick Sideburns */}
          <path d="M31 34v10M65 34v10" stroke="#4a3122" strokeWidth="3.2" strokeLinecap="round" />
          {/* Hype Eyes */}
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
          {/* Big Announcer Grin / Shock */}
          {isImpressed ? (
            <path d="M39 45c5 7 13 7 18 0H39z" fill="#ffffff" stroke="#2b211c" strokeWidth="2" />
          ) : isWincing ? (
            <path d="M41 49c4-4 10-4 14 0" stroke="#2b211c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M41 46c4 3 10 3 14 0" stroke="#2b211c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          )}
        </g>
      )}
    </svg>
  );
};

const ALIEN_LOOKS = [
  { skin: '#8bc462', robe: '#4d7c0f', eyes: [40, 56], antennae: 'M40 18c-3-7-8-9-12-10M56 18c3-7 8-9 12-10', maskTilt: -7 },
  { skin: '#7dd3a8', robe: '#0f766e', eyes: [38, 48, 58], antennae: 'M48 16V5', maskTilt: 5 },
  { skin: '#b8a2e8', robe: '#6d28d9', eyes: [48], antennae: 'M38 19c-5-5-11-5-15-3M58 19c5-5 11-5 15-3', maskTilt: -12 }
];

/** NGX guests: three aliens, each in a human face that doesn't quite fit. */
const AlienPortraitSvg: React.FC<{
  variant: number;
  mood: JudgeMood;
  reacting: boolean;
  compact?: boolean;
}> = ({ variant, mood, reacting, compact = false }) => {
  const look = ALIEN_LOOKS[variant % ALIEN_LOOKS.length];
  const oneAntenna = variant % ALIEN_LOOKS.length === 1;
  return (
    <svg
      viewBox="0 0 96 86"
      className={`alien-portrait-glow ${compact ? 'w-10 h-9' : 'w-16 h-14'} sm:w-20 sm:h-[72px] mx-auto block select-none ${
        reacting ? 'animate-judge-react' : ''
      }`}
      aria-hidden="true"
    >
      <circle cx="48" cy="44" r="38" fill="#1c2b1a" stroke="#a3e635" strokeWidth="2" />
      <path d="M18 82c3-14 14-21 30-21s27 7 30 21H18z" fill={look.robe} stroke="#2b211c" strokeWidth="2.4" />
      <path d={look.antennae} stroke={look.skin} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx={oneAntenna ? 48 : 28} cy={oneAntenna ? 5 : 8} r="3" fill="#a3e635" />
      {!oneAntenna && <circle cx="68" cy="8" r="3" fill="#a3e635" />}
      <ellipse cx="48" cy="38" rx="17" ry="19" fill={look.skin} stroke="#2b211c" strokeWidth="2.4" />
      {/* The human mask */}
      <g transform={`rotate(${look.maskTilt} 48 40)`}>
        <rect x="36" y="27" width="24" height="19" rx="5" fill="#f7d5b9" fillOpacity="0.92" stroke="#5c4230" strokeWidth="1.6" />
        {look.eyes.map((x) => (
          <circle key={x} cx={x} cy="35" r="2.6" fill="#1c1917" />
        ))}
        <path
          d={mood === 'high' ? 'M41 42c4 3 10 3 14 0' : mood === 'low' ? 'M41 44c4-3 10-3 14 0' : 'M42 43h12'}
          stroke="#b91c1c"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <circle cx="36" cy="52" r="2" fill={look.robe} opacity="0.6" />
      <circle cx="60" cy="54" r="2.6" fill={look.robe} opacity="0.6" />
    </svg>
  );
};

/** How the bench sits: three across, or folded into two rows on a phone when guests turn up. */
const benchGrid = (count: number) =>
  count <= 3
    ? 'grid-cols-3'
    : count === 4
    ? 'grid-cols-2 sm:grid-cols-4'
    : count === 5
    ? 'grid-cols-6'
    : 'grid-cols-3 sm:grid-cols-6';

/** Score medals: gold for a 10, butter for 8 and up, cream for the rest. */
const medalStyle = (score: number): React.CSSProperties => ({
  background:
    score === 10
      ? 'radial-gradient(circle at 35% 30%, #fcf4ce 0%, #f6e59d 45%, #d9ab55 100%)'
      : score >= 8
      ? 'radial-gradient(circle at 35% 30%, #fffaf0 0%, #f6e59d 70%, #ecd9b4 100%)'
      : 'radial-gradient(circle at 35% 30%, #ffffff 0%, #fffaf0 60%, #f1e4ce 100%)',
  boxShadow: `inset 0 0 0 3px #fffaf0, inset 0 0 0 5px #c0392b, ${
    score === 10 ? '0 0 16px rgba(217,164,56,0.65), ' : ''
  }0 4px 0 rgba(74,46,32,0.3)`
});

export const JudgesScorecardModal: React.FC<JudgesScorecardModalProps> = ({
  evaluation,
  isFinalBoss,
  nextStopLabel,
  onAdvanceOnWin,
  onRematchOnLoss,
  onReturnToMapOnLoss,
  onChangeLoadout,
  fighterName,
  fighterCardSrc,
  boutPoints = 0,
  portraitSync = null
}) => {
  // Stage progression:
  // 0: Judges reacting briefly
  // 1..n: one card lifted at a time
  // n + 1: Cumulative total revealed
  // n + 2: Win/Loss verdict & consequence buttons active
  const [revealStage, setRevealStage] = useState<number>(0);
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle');
  const timersRef = useRef<number[]>([]);
  // Tapping to skip must not play the verdict or the fanfare twice
  const verdictPlayedRef = useRef<boolean>(false);
  const fanfarePlayedRef = useRef<boolean>(false);
  const panelRef = useDialogFocus(Boolean(evaluation));

  const playVerdict = (result: JudgesEvaluationResult) => {
    if (verdictPlayedRef.current) return;
    verdictPlayedRef.current = true;
    sounds.playJudgeVerdict(result.won, result.isPerfect);
    triggerHaptic(result.won ? [40, 25, 80] : [60, 40, 60]);
  };

  const playWinFanfare = (result: JudgesEvaluationResult) => {
    if (!result.won || fanfarePlayedRef.current) return;
    fanfarePlayedRef.current = true;
    if (result.isPerfect) sounds.playTranscendentChoir();
    else sounds.playFanfare();
    try {
      confetti({
        particleCount: result.isPerfect ? 130 : 75,
        spread: 75,
        origin: { y: 0.6 },
        disableForReducedMotion: true
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!evaluation) return;
    setRevealStage(0);
    verdictPlayedRef.current = false;
    fanfarePlayedRef.current = false;

    const timers: number[] = [];
    timersRef.current = timers;

    sounds.playJudgeReact();
    triggerHaptic([18]);

    let at = 480;
    evaluation.judges.forEach((judge, idx) => {
      timers.push(
        window.setTimeout(() => {
          setRevealStage(idx + 1);
          sounds.playJudgeCardLift(idx, judge.score);
          triggerHaptic([24]);
        }, at)
      );
      at += judge.isGuest ? 350 : 500;
    });

    timers.push(
      window.setTimeout(() => {
        setRevealStage(evaluation.judges.length + 1);
        playVerdict(evaluation);
      }, at)
    );
    timers.push(
      window.setTimeout(() => {
        setRevealStage(evaluation.judges.length + 2);
        playWinFanfare(evaluation);
      }, at + 370)
    );

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [evaluation]);

  if (!evaluation) return null;

  const { judges, totalScore, maxTotal, winThreshold, won, isPerfect, goldenBowl } = evaluation;
  const hasGuests = judges.some((judge) => judge.isGuest);
  // Any guests at all: everything tightens up so the verdict still fits a phone
  const compact = judges.length > 3;
  const totalRevealed = revealStage >= judges.length + 1;
  const verdictRevealed = revealStage >= judges.length + 2;

  const skipReveal = () => {
    if (verdictRevealed) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setRevealStage(judges.length + 2);
    playVerdict(evaluation);
    playWinFanfare(evaluation);
  };

  const shareScorecard = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `My Second Asshole — ${totalScore}/${maxTotal} judges · ${evaluation.playerLengthCm.toFixed(1)}cm · ${Math.round(
      evaluation.playerWeightGrams
    )}g · vs ${evaluation.opponentName} · ${won ? 'Bout Victory' : 'Bout Lost'}`;
    const url = window.location.origin + window.location.pathname;
    try {
      if (!navigator.share) throw new Error('no share sheet');
      await navigator.share({ title: 'My Second Asshole', text, url });
    } catch (error) {
      // Closed the share sheet on purpose: leave them be
      if (error instanceof Error && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareState('copied');
        window.setTimeout(() => setShareState('idle'), 2200);
      } catch {
        // no clipboard either
      }
    }
  };

  const loadoutButton = onChangeLoadout && (
    <button
      type="button"
      onClick={onChangeLoadout}
      className="plaque-btn min-h-[50px] px-4 rounded-xl font-display font-bold text-sm text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
    >
      CHANGE LOADOUT
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Judges scorecard"
      className="fixed inset-0 z-55 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-[#2b211c]/80 overflow-y-auto overscroll-contain"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={skipReveal}
        title={verdictRevealed ? undefined : 'Tap to skip reveal'}
        className={`card-frame msa-trophy-frame max-w-xl w-full ${
          compact ? 'p-5 space-y-2.5' : 'p-6 space-y-4'
        } sm:p-7 sm:space-y-4 my-auto text-[#2b211c] animate-panel-pop outline-none`}
      >
        {/* 1. Olympic Official Bench Header */}
        <div className={`text-center space-y-1 border-b-2 border-[#c9973f] ${compact ? 'pb-1.5' : 'pb-2.5'}`}>
          <div
            className={`${compact ? 'hidden sm:flex' : 'flex'} items-center justify-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-[#8f3828]`}
          >
            <span aria-hidden="true" className="text-[#c9973f]">◆</span>
            <span>{isFinalBoss ? 'Royal Throne Championship Panel' : 'Sanctioned Judges’ Bench'}</span>
            <span aria-hidden="true" className="text-[#c9973f]">◆</span>
            {(hasGuests || goldenBowl) && (
              <span className="gold-seal rounded-full px-2 py-0.5 text-[10px] font-black tracking-wider">◆ NGX</span>
            )}
          </div>
          {fighterCardSrc && (
            <div className="flex flex-col items-center gap-1 pb-1">
              <img
                src={fighterCardSrc}
                alt=""
                width={512}
                height={512}
                fetchPriority="high"
                decoding="async"
                draggable={false}
                className="card-frame-sm w-16 h-16 sm:w-20 sm:h-20 object-cover shrink-0"
              />
              {fighterName && <div className="name-treatment text-sm max-w-full truncate">{fighterName}</div>}
            </div>
          )}
          <h2 className={`${compact ? 'text-lg' : 'text-2xl'} sm:text-3xl name-treatment leading-tight`}>
            {revealStage === 0
              ? 'Judges Reviewing Specimen...'
              : !totalRevealed
              ? 'Official Scorecards'
              : isPerfect
              ? `PERFECT ${maxTotal} / ${maxTotal}!`
              : won
              ? 'Bout Victory!'
              : 'Bout Lost'}
          </h2>
          <p className="text-xs font-mono text-[#5c4a40] tabular-nums">
            Your Log: <strong className="text-[#2b211c]">{evaluation.playerLengthCm.toFixed(1)} cm</strong> ·{' '}
            {Math.round(evaluation.playerWeightGrams)}g · {evaluation.playerQualityScore}% qual
            {' · '}
            vs {evaluation.opponentName} ({evaluation.opponentLengthCm.toFixed(1)} cm
            {evaluation.opponentStatus === 'snapped' ? ' snapped' : ''})
          </p>
          {hasGuests && (
            <p className="inline-flex items-center rounded-full bg-[#16240f] border border-[#84cc16] px-3 py-1 text-[10px] font-mono font-black tracking-wider text-[#d9f99d] shadow-[0_0_14px_rgba(163,230,53,0.35)]">
              ◆ ALIEN GUEST JUDGES SEATED
            </p>
          )}
        </div>

        {/* 2. Three Distinct Judges & Sequential Lifting Scorecards */}
        <div className={`grid ${compact ? 'gap-1.5' : 'gap-2'} sm:gap-3 items-stretch ${benchGrid(judges.length)}`}>
          {judges.map((judge, idx) => {
            const cardLifted = revealStage >= idx + 1;
            const mood: JudgeMood = !cardLifted
              ? 'waiting'
              : judge.score >= 8
              ? 'high'
              : judge.score >= 5
              ? 'mid'
              : 'low';

            return (
              <div
                key={judge.judgeId}
                className={`rounded-2xl bg-[#fffaf0] border-2 border-[#c9973f] ${
                  compact ? 'p-1.5 gap-1' : 'p-2 gap-2'
                } sm:p-3 sm:gap-2 flex flex-col justify-between items-center text-center shadow-xs min-w-0 ${
                  judges.length === 5 ? `col-span-2 ${idx === 3 ? 'col-start-2' : ''}` : ''
                } ${judge.isGuest ? 'alien-guest-card' : ''}`}
              >
                {/* Judge Identity + Live Reaction */}
                <div className="w-full space-y-1">
                  {judge.isGuest ? (
                    <AlienPortraitSvg
                      variant={judge.alienVariant ?? 0}
                      mood={mood}
                      reacting={revealStage === 0}
                      compact={compact}
                    />
                  ) : (
                    <JudgePortraitSvg
                      judgeId={judge.judgeId}
                      mood={mood}
                      reacting={revealStage === 0}
                      compact={compact}
                    />
                  )}
                  <div
                    className={`${compact ? 'text-[11px]' : 'text-xs'} sm:text-sm font-display font-bold text-[#2b211c] leading-tight truncate ${
                      judge.isGuest ? 'alien-glyphs' : ''
                    }`}
                  >
                    {judge.name}
                  </div>
                  <div
                    className={`text-[10px] font-mono font-bold uppercase tracking-tight truncate ${
                      compact ? 'hidden sm:block' : ''
                    } ${judge.isGuest ? 'text-[#3f6212]' : 'text-[#6e5849]'}`}
                  >
                    {judge.title}
                  </div>
                </div>

                {/* Stylised Lifted Olympic Scorecard (1-10) */}
                <div
                  className={`w-full flex flex-col items-center justify-center ${
                    compact ? 'min-h-[60px]' : 'min-h-[96px]'
                  } sm:min-h-[112px]`}
                >
                  {cardLifted ? (
                    <div className="animate-judge-card-lift flex flex-col items-center">
                      <div
                        className={`${compact ? 'w-12 h-12' : 'w-[72px] h-[72px]'} sm:w-20 sm:h-20 rounded-full border-[2.5px] flex items-center justify-center ${
                          judge.score >= 8 ? 'text-[#6e1f14]' : 'text-[#2b211c]'
                        } ${judge.score === 10 ? 'border-[#a97c2f]' : 'border-[#c9973f]'}`}
                        style={medalStyle(judge.score)}
                      >
                        <span
                          className={`font-mono font-black leading-none tabular-nums ${
                            judge.isGuest
                              ? `alien-glyphs ${compact ? 'text-base' : 'text-2xl'} sm:text-2xl`
                              : `${compact ? 'text-2xl' : 'text-4xl'} sm:text-[40px]`
                          }`}
                        >
                          {judge.isGuest ? judge.glyphScore : judge.score}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono font-bold mt-1.5 tabular-nums whitespace-nowrap text-[#8f3828]">
                        {judge.score === 10 ? '◆ PERFECT ◆' : judge.isGuest ? `= ${judge.score} / 10` : '/ 10'}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <div
                        className={`${
                          compact ? 'w-12 h-12' : 'w-[72px] h-[72px]'
                        } sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-[#c9973f] bg-[#f7ecd2] flex items-center justify-center px-1`}
                      >
                        <span
                          className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-display font-bold text-center leading-tight text-[#7c6556]`}
                        >
                          {revealStage === 0 ? 'Judging...' : 'Ready'}
                        </span>
                      </div>
                      {/* Holds the space so nothing jumps when the score lands */}
                      <div className="text-[10px] font-mono font-bold mt-1.5 opacity-0" aria-hidden="true">
                        / 10
                      </div>
                    </div>
                  )}
                </div>

                {/* Clear Judge Reason Note */}
                <div className={`w-full ${compact ? 'min-h-[22px]' : 'min-h-[28px]'} flex flex-col justify-center`}>
                  {cardLifted ? (
                    <>
                      <div className="text-[10.5px] font-display font-bold text-[#a84234] leading-tight truncate">
                        “{judge.reactionLine}”
                      </div>
                      <div className="text-[9.5px] font-mono text-[#5c4a40] leading-tight truncate mt-0.5">
                        {judge.breakdownNote}
                      </div>
                    </>
                  ) : (
                    <div className="text-[10px] font-mono text-[#7c6556] truncate">
                      {judge.criterion}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 3. Clearly Separated Cumulative Total & Threshold */}
        <div
          className={`rounded-2xl border-2 ${compact ? 'px-3 py-2' : 'px-4 py-3'} transition-colors ${
            !totalRevealed
              ? 'bg-[#f7ecd2] border-[#c9973f]'
              : isPerfect
              ? 'border-[#a97c2f] animate-judge-total-pop'
              : won
              ? 'border-[#c9973f] animate-judge-total-pop'
              : 'border-[#c0392b] animate-judge-total-pop'
          }`}
          style={{
            background: !totalRevealed
              ? undefined
              : isPerfect
              ? 'linear-gradient(180deg, #fcf4ce 0%, #f6e59d 60%, #ecd9b4 100%)'
              : 'linear-gradient(180deg, #fffaf0 0%, #f7ecd2 65%, #f1e4ce 100%)',
            boxShadow: 'inset 0 0 0 3px #c0392b, inset 0 0 0 5px #fffaf0, 0 4px 0 rgba(74,46,32,0.22)'
          }}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#5c4a40]">
                Cumulative Olympic Total
              </div>
              <div className="text-xs font-mono font-semibold text-[#4a3931] tabular-nums mt-0.5">
                Pass Mark: <strong>{winThreshold} / {maxTotal}</strong>
              </div>
            </div>

            <div className="text-right tabular-nums">
              {totalRevealed ? (
                <div className="flex items-baseline gap-1.5">
                  {isPerfect && <CrownGoldIcon className="w-7 h-7 self-center mr-0.5" />}
                  <span className="msa-foil-total font-mono font-black leading-none tabular-nums">
                    {totalScore}
                  </span>
                  <span className="text-base sm:text-lg font-mono font-bold text-[#8f3828] tabular-nums">
                    / {maxTotal}
                  </span>
                </div>
              ) : (
                <div className="text-xl font-mono font-bold text-[#7c6556]">— / {maxTotal}</div>
              )}
            </div>
          </div>

          {goldenBowl && totalRevealed && (
            <div className="golden-banner mt-2.5 px-3 py-1.5 text-xs rounded-lg border border-[#a88227] text-center font-mono font-black tracking-wide text-[#5c4206]">
              ◆ GOLDEN BOWL +10%
              {boutPoints > 0 && ` · +${(boutPoints - Math.round(boutPoints / 1.1)).toLocaleString()} pts`}
            </div>
          )}

          {verdictRevealed && (
            <div className="mt-2.5 pt-2.5 border-t border-[#2b211c]/15 flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-display font-bold text-[#2b211c] min-w-0 flex-1 break-words">
                {won
                  ? isFinalBoss
                    ? 'You dethroned Sir FlusheLot and won the Championship!'
                    : `Cleared! Next stop${nextStopLabel ? `: ${nextStopLabel}` : ' unlocked on the map'}.`
                  : `Fell ${winThreshold - totalScore} pt${winThreshold - totalScore === 1 ? '' : 's'} short of ${winThreshold}/${maxTotal} — stall blocked.`}
              </div>
            </div>
          )}
        </div>

        {/* 4. Share + Action Buttons (Shown only after total + win/loss verdict land) */}
        {verdictRevealed && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p role="status" className="text-[11px] font-mono font-bold text-[#5c4a40] min-w-0">
              {portraitSync === 'saving' && 'Saving to Portrait…'}
              {portraitSync === 'saved' && '✓ Saved to your Portrait record'}
              {portraitSync === 'signed-out' && (
                <>
                  Not saved —{' '}
                  <a
                    href={PORTRAIT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="underline text-[#8f3828] inline-flex items-center min-h-[44px] rounded-md focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                  >
                    sign in on Portrait
                  </a>{' '}
                  to keep records; this card won't repost{won && ', but the win is queued for the next save'}
                </>
              )}
              {portraitSync === 'error' &&
                `Couldn't save to Portrait — this card won't repost next bout${
                  won ? ', but the win is queued for the next save' : ''
                }`}
            </p>
            <button
              type="button"
              onClick={shareScorecard}
              className="plaque-btn min-h-[44px] px-3.5 rounded-xl font-display font-bold text-sm text-[#2b211c] inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
            >
              {shareState === 'copied' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{shareState === 'copied' ? 'Copied' : 'Share scorecard'}</span>
            </button>
          </div>
        )}

        {verdictRevealed && (
          <div
            className="sticky z-10 flex flex-col sm:flex-row items-stretch gap-2.5 animate-panel-pop rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] p-2 shadow-[inset_0_3px_0_#c0392b,0_-6px_20px_rgba(74,46,32,0.22)]"
            style={{ bottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            {won ? (
              <>
                <button
                  type="button"
                  onClick={onAdvanceOnWin}
                  className="plaque-btn-coral flex-1 min-h-[50px] px-5 rounded-xl font-display font-bold text-base sm:text-lg text-[#231714] flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <span className="min-w-0 truncate">{isFinalBoss ? 'Claim Championship Trophy' : 'NEXT MATCH'}</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </button>
                {loadoutButton}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onRematchOnLoss}
                  className="plaque-btn-coral flex-1 min-h-[50px] px-5 rounded-xl font-display font-bold text-base text-[#231714] flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 truncate">Rematch {evaluation.opponentName}</span>
                </button>
                {loadoutButton}
                <button
                  type="button"
                  onClick={onReturnToMapOnLoss}
                  className="plaque-btn flex items-center justify-center gap-1.5 min-h-[50px] px-4 rounded-xl font-display font-bold text-sm text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
                >
                  <MapIcon className="w-4 h-4 shrink-0" />
                  <span>Food Court Map</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
