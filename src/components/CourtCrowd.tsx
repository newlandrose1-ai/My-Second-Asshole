import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PoopQualityTier } from '../types/game';
import { sounds, type CrowdSound } from '../utils/audio';
import { ALL_COMPETITORS } from '../utils/gameData';
import { RivalAvatar } from './GameIcons';

type Mood = 'idle' | 'silence' | CrowdSound;

const MOOD_MS: Record<Mood, number> = {
  idle: 0,
  gasp: 1100,
  ooh: 700,
  applause: 1900,
  ovation: 2800,
  groan: 1900,
  silence: 1900,
  cough: 0
};

/** Seats filled in each round: 1, 2, 3 and the final */
const SEATS_BY_TIER = [4, 6, 8, 9];
/** The crowd goes still and leans in from here */
const LEAN_AT = 60;
/** About to snap. Kept high so a gasp always means trouble, not normal play. */
const GASP_AT = 87;

const CROWD_CSS = `
.cc-row { transition: transform 320ms ease-out; transform: translateY(6px); }
.cc-row.is-tense { transform: translateY(0); }
.cc-row.is-away { transform: translateY(120%); opacity: 0; transition: transform 420ms ease-in 250ms, opacity 100ms linear 570ms; }
.cc-seat { animation: ccIdle 2.6s ease-in-out infinite; animation-delay: var(--cc-d); }
@keyframes ccIdle { 50% { transform: translateY(2.5px); } }
.is-tense .cc-seat { animation: none; }
.cc-gasp .cc-seat { animation: ccGasp 420ms ease-out both; animation-delay: var(--cc-q); }
@keyframes ccGasp { 40% { transform: translateY(-9px); } 100% { transform: translateY(-3px); } }
.cc-ooh .cc-seat { animation: ccOoh 520ms ease-out both; animation-delay: var(--cc-q); }
@keyframes ccOoh { 45% { transform: translateY(-6px) rotate(5deg); } }
.cc-applause .cc-seat { animation: ccClap 300ms ease-in-out infinite; animation-delay: var(--cc-q); }
@keyframes ccClap { 50% { transform: translateY(-4px) rotate(3deg); } }
.cc-ovation .cc-seat { animation: ccOvation 380ms ease-in-out infinite; animation-delay: var(--cc-q); }
@keyframes ccOvation { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(-12px) rotate(-3deg); } }
.cc-groan .cc-seat { animation: ccGroan 900ms ease-out both; animation-delay: var(--cc-q); }
@keyframes ccGroan { to { transform: translateY(9px) rotate(-7deg); } }
.cc-silence .cc-seat { animation: none; }
.cc-silence .cc-seat.is-cougher { animation: ccCough 420ms ease-in-out 950ms 1; }
@keyframes ccCough { 25%, 70% { transform: translateY(4px); } 50% { transform: translateY(0); } }
`;

interface CourtCrowdProps {
  opponentId: string;
  /** Rivals knocked out on this climb. They get seats first. */
  beatenIds: string[];
  tier: number;
  tension: number;
  lastSmackTimestamp: number;
  lastSmackBonus: number;
  lastShartTimestamp: number;
  /** The player's log is longer than a rival who has finished */
  passedRival: boolean;
  /** How the player's log ended, or null while it is still going */
  outcome: 'clean' | 'dropped' | 'snapped' | null;
  qualityTier: PoopQualityTier;
  /** Duck out of the way, so the log can be inspected */
  away: boolean;
}

/** The food court turns up to watch. Sits along the bottom edge of the bowl and never blocks a tap. */
export const CourtCrowd: React.FC<CourtCrowdProps> = ({
  opponentId,
  beatenIds,
  tier,
  tension,
  lastSmackTimestamp,
  lastSmackBonus,
  lastShartTimestamp,
  passedRival,
  outcome,
  qualityTier,
  away
}) => {
  const beatenKey = beatenIds.join();
  const seats = useMemo(() => {
    const others = Object.keys(ALL_COMPETITORS).filter((id) => id !== opponentId);
    const beaten = beatenKey.split(',');
    const ordered = [...others.filter((id) => beaten.includes(id)), ...others.filter((id) => !beaten.includes(id))];
    const seated = ordered.slice(0, SEATS_BY_TIER[tier] ?? SEATS_BY_TIER[0]);
    // Best seats are in the middle
    return seated.reduce<string[]>((row, id, i) => (i % 2 ? [...row, id] : [id, ...row]), []);
  }, [opponentId, beatenKey, tier]);

  const [mood, setMood] = useState<Mood>('idle');
  const timerRef = useRef<number | undefined>(undefined);
  const coughRef = useRef<number | undefined>(undefined);
  const finished = outcome !== null;
  const finishedRef = useRef(finished);
  finishedRef.current = finished;

  const reactRef = useRef((next: Mood) => {
    window.clearTimeout(timerRef.current);
    window.clearTimeout(coughRef.current);
    setMood(next);
    if (next === 'silence') {
      // Nobody says a word. Then one cough.
      sounds.stopCrowd();
      coughRef.current = window.setTimeout(() => sounds.playCrowd('cough'), 950);
    } else if (next !== 'idle') {
      sounds.playCrowd(next);
    }
    if (MOOD_MS[next]) timerRef.current = window.setTimeout(() => setMood('idle'), MOOD_MS[next]);
  });
  const react = reactRef.current;

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      window.clearTimeout(coughRef.current);
      sounds.stopCrowd();
    },
    []
  );

  const gaspedRef = useRef(false);
  useEffect(() => {
    if (tension < LEAN_AT) gaspedRef.current = false;
    else if (tension >= GASP_AT && !gaspedRef.current && !finishedRef.current) {
      gaspedRef.current = true;
      react('gasp');
    }
  }, [tension, react]);

  const seenSmackRef = useRef(lastSmackTimestamp);
  useEffect(() => {
    if (lastSmackTimestamp === seenSmackRef.current) return;
    seenSmackRef.current = lastSmackTimestamp;
    if (lastSmackTimestamp && lastSmackBonus && !finishedRef.current) react('ooh');
  }, [lastSmackTimestamp, lastSmackBonus, react]);

  const seenShartRef = useRef(lastShartTimestamp);
  useEffect(() => {
    if (lastShartTimestamp === seenShartRef.current) return;
    seenShartRef.current = lastShartTimestamp;
    if (lastShartTimestamp && !finishedRef.current) react('silence');
  }, [lastShartTimestamp, react]);

  useEffect(() => {
    // A gasp is a warning, so applause never talks over it
    if (passedRival && !gaspedRef.current && !finishedRef.current) react('applause');
  }, [passedRival, react]);

  const qualityRef = useRef(qualityTier);
  qualityRef.current = qualityTier;
  useEffect(() => {
    if (outcome === 'clean') {
      react(qualityRef.current === 'sentient' || qualityRef.current === 'transcendent' ? 'ovation' : 'applause');
    } else if (outcome) react('groan');
    else react('idle');
  }, [outcome, react]);

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 overflow-hidden rounded-b-2xl pointer-events-none pt-4" aria-hidden="true">
      <style>{CROWD_CSS}</style>
      <div
        data-mood={mood}
        className={`cc-row cc-${mood} ${tension >= LEAN_AT && !finished ? 'is-tense' : ''} ${away ? 'is-away' : ''} flex justify-center gap-0.5 sm:gap-2 px-2`}
      >
        {seats.map((id, i) => (
          <div
            key={id}
            className={`cc-seat shrink-0 -mb-2 ${i === 0 ? 'is-cougher' : ''}`}
            style={{ '--cc-d': `${-((i * 0.73) % 2.6)}s`, '--cc-q': `${((i * 7) % 5) * 45}ms` } as React.CSSProperties}
          >
            <RivalAvatar competitorId={id} className="w-8 h-8 sm:w-11 sm:h-11" />
          </div>
        ))}
      </div>
    </div>
  );
};
