import React, { useEffect, useRef, useState } from 'react';
import { Volume2Icon, VolumeXIcon } from 'lucide-react';
import type { ComposedMealProfile, PlayerSkinId } from '../types/game';
import { sounds, triggerHaptic } from '../utils/audio';
import { ROSTER_CARDS } from '../utils/rosterCards';
import { RivalAvatar } from './GameIcons';
import { RotatableSpecimenStage } from './RotatableSpecimenStage';

/** Everything the ceremony reads out. Captured as the title is won, so later changes can't touch it. */
export interface CeremonyDetails {
  fighterId: PlayerSkinId;
  fighterName: string;
  lengthCm: number;
  weightGrams: number;
  meal: ComposedMealProfile;
  silver: { id: string; name: string; lengthCm: number };
  /** The last different rival beaten on the way to the final */
  bronze: { id: string; name: string; venue: string } | null;
}

type Step = 'rise' | 'bronze' | 'silver' | 'gold' | 'log' | 'anthem' | 'flush';

const STEPS: { step: Step; ms: number }[] = [
  { step: 'rise', ms: 2200 },
  { step: 'bronze', ms: 2400 },
  { step: 'silver', ms: 2400 },
  { step: 'gold', ms: 3200 },
  { step: 'log', ms: 3200 },
  { step: 'anthem', ms: 16500 },
  { step: 'flush', ms: 3400 }
];

const CEREMONY_CSS = `
.mc-rise { animation: mcRise 700ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes mcRise { from { transform: translateY(60px); opacity: 0; } to { transform: none; opacity: 1; } }
.mc-present { animation: mcPresent 1400ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes mcPresent { from { transform: translateX(-110%); } to { transform: none; } }
.mc-medal { transform-origin: 50% 0; animation: mcMedal 1100ms ease-out both; }
@keyframes mcMedal { 0% { transform: translateY(-26px) rotate(0); opacity: 0; } 35% { transform: none; opacity: 1; } 55% { transform: rotate(7deg); } 75% { transform: rotate(-4deg); } 100% { transform: rotate(0); } }
.mc-flag { transform: translateY(190px); opacity: 0; transition: transform 14500ms linear, opacity 500ms ease-out; }
.mc-flag.is-up { transform: none; opacity: 1; }
.mc-stage { height: 358px; }
.mc-log { height: 124px; }
@media (max-height: 700px) { .mc-stage { height: 318px; } .mc-log { height: 112px; } }
`;

const PLACE = {
  gold: { label: '1', block: 'h-[116px] bg-gradient-to-b from-[#fff3c4] to-[#eec95c] border-[#a88227]', disc: '#eec95c', rim: '#a88227' },
  silver: { label: '2', block: 'h-[86px] bg-gradient-to-b from-[#fbfaf7] to-[#cfccc4] border-[#8b877d]', disc: '#dcd9d1', rim: '#8b877d' },
  bronze: { label: '3', block: 'h-[66px] bg-gradient-to-b from-[#f0c9a0] to-[#c08552] border-[#7d5230]', disc: '#cd9462', rim: '#7d5230' }
} as const;
type Place = keyof typeof PLACE;

const Medal: React.FC<{ place: Place; className: string }> = ({ place, className }) => (
  <svg viewBox="0 0 40 62" className={`mc-medal ${className}`} aria-hidden="true">
    <path d="M6 0h10l6 32h-6zM34 0H24l-6 32h6z" fill="#c0392b" stroke="#6e1f14" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="20" cy="45" r="14.5" fill={PLACE[place].disc} stroke={PLACE[place].rim} strokeWidth="2.5" />
    <circle cx="20" cy="45" r="10" fill="none" stroke={PLACE[place].rim} strokeWidth="1" />
    <text x="20" y="50.5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#2b211c">
      {PLACE[place].label}
    </text>
  </svg>
);

interface MedalCeremonyProps {
  details: CeremonyDetails;
  onDone: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export const MedalCeremony: React.FC<MedalCeremonyProps> = ({ details, onDone, soundEnabled, onToggleSound }) => {
  const { fighterId, fighterName, lengthCm, weightGrams, meal, silver, bronze } = details;
  const [index, setIndex] = useState(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const panelRef = useRef<HTMLElement | null>(null);

  const { step } = STEPS[index];
  const reached = (wanted: Step) => index >= STEPS.findIndex((s) => s.step === wanted);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDoneRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      sounds.stopAnthem();
      sounds.stopCrowd();
    };
  }, []);

  useEffect(() => {
    const current = STEPS[index];
    if (current.step === 'bronze' || current.step === 'silver') {
      sounds.playStepUnlock();
      sounds.playCrowd('applause');
      triggerHaptic([20]);
    } else if (current.step === 'gold') {
      sounds.playFanfare();
      sounds.playCrowd('ovation');
      triggerHaptic([40, 25, 80]);
    } else if (current.step === 'log') {
      sounds.playTranscendentChoir();
    } else if (current.step === 'anthem') {
      sounds.playAnthem();
    } else if (current.step === 'flush') {
      sounds.playFlush();
      triggerHaptic([60, 40, 100]);
    }
    const timer = window.setTimeout(() => {
      if (index + 1 < STEPS.length) setIndex(index + 1);
      else onDoneRef.current();
    }, current.ms);
    return () => window.clearTimeout(timer);
  }, [index]);

  const lines: Record<Step, [string, string]> = {
    rise: ['Medal Ceremony', 'All rise.'],
    bronze: ['Bronze', bronze ? `${bronze.name}, ${bronze.venue}` : 'Not awarded'],
    silver: ['Silver', `${silver.name}, ${silver.lengthCm.toFixed(1)} cm`],
    gold: ['Gold', `${fighterName}, ${lengthCm.toFixed(1)} cm`],
    log: ['The winning log', `${lengthCm.toFixed(1)} cm. ${Math.round(weightGrams)} g. Presented on velvet.`],
    anthem: ['Anthem of the Food Court', 'Please remain standing.'],
    flush: ['The Ceremonial Flush', 'The court thanks its champion.']
  };
  const [heading, line] = lines[step];

  const podium: { place: Place; name: string; face: React.ReactNode }[] = [
    { place: 'silver', name: silver.name, face: <RivalAvatar competitorId={silver.id} className="w-14 h-14" /> },
    {
      place: 'gold',
      name: fighterName,
      face: (
        <img
          src={ROSTER_CARDS[fighterId]}
          alt=""
          width={512}
          height={512}
          draggable={false}
          className="card-frame-sm w-[92px] h-[92px] object-cover"
        />
      )
    },
    {
      place: 'bronze',
      name: bronze?.name ?? '',
      face: bronze && <RivalAvatar competitorId={bronze.id} className="w-14 h-14" />
    }
  ];

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label="Medal ceremony"
      className="card-frame max-w-md mx-auto w-full p-4 sm:p-5 outline-none"
    >
      <style>{CEREMONY_CSS}</style>
      <div className="relative overflow-hidden rounded-xl border-2 border-[#c9973f] bg-gradient-to-b from-[#fffaf0] to-[#ecd9b4]">
        <div className="mc-stage relative">
          {/* Flags go up over the length of the anthem. The poles stand behind the podium. */}
          <div className="absolute inset-0 grid grid-cols-3 px-2" aria-hidden="true">
            {podium.map(({ place, face }) => (
              <div key={place} className={`relative ${place === 'gold' ? 'mt-2' : place === 'silver' ? 'mt-7' : 'mt-10'}`}>
                <span className="absolute left-3 bottom-0 top-1 w-1 bg-[#8a6d56]" />
                <span className="absolute left-2 top-0 w-3 h-3 rounded-full bg-[#eec95c] border-2 border-[#a88227]" />
                {face && (
                  <div
                    className={`mc-flag absolute left-4 top-2.5 w-[64px] h-[42px] border-2 border-[#6e1f14] bg-gradient-to-r from-[#c0392b] via-[#fffaf0] to-[#c0392b] flex items-center justify-center ${reached('anthem') ? 'is-up' : ''}`}
                  >
                    {place === 'gold' ? (
                      <img src={ROSTER_CARDS[fighterId]} alt="" className="w-8 h-8 rounded object-cover" />
                    ) : (
                      <RivalAvatar competitorId={place === 'silver' ? silver.id : bronze!.id} className="w-8 h-8" />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Podium. Each step's number makes way for the medal. */}
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-3 items-end px-2">
            {podium.map(({ place, name, face }) => {
              const awarded = !!face && reached(place);
              return (
                <div key={place} className="flex flex-col items-center min-w-0">
                  {awarded && <div className="mc-rise">{face}</div>}
                  <div
                    className={`w-full border-2 border-b-0 rounded-t-lg flex flex-col items-center px-1 ${PLACE[place].block}`}
                  >
                    {awarded ? (
                      <>
                        <Medal place={place} className={place === 'gold' ? 'w-10 h-[62px]' : 'w-7 h-[42px]'} />
                        <span className="mt-0.5 text-[10.5px] leading-tight font-display font-bold text-center text-[#2b211c] line-clamp-2 break-words">
                          {name}
                        </span>
                      </>
                    ) : (
                      <span className="mt-2.5 font-display font-black text-2xl leading-none text-[#2b211c]">
                        {PLACE[place].label}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* The log, on its cushion */}
        <div className="mc-log relative border-t-2 border-[#a88227] bg-[#8f2e22] overflow-hidden">
          {reached('log') && (
            <div className="mc-present absolute inset-0">
              <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 w-full h-full" aria-hidden="true">
                <path d="M34 62Q160 42 286 62Q300 88 290 110Q160 124 30 110Q20 88 34 62Z" fill="#5b1a4a" stroke="#2f0b26" strokeWidth="3" />
                <path d="M46 68Q160 50 274 68Q284 84 276 98Q160 110 44 98Q36 84 46 68Z" fill="#7a2663" />
                <path d="M34 62Q160 42 286 62" fill="none" stroke="#e2b64e" strokeWidth="3" strokeDasharray="5 3" />
                {[[32, 64], [288, 64], [30, 108], [290, 108]].map(([x, y]) => (
                  <g key={`${x}-${y}`} fill="#e2b64e" stroke="#8a5a10" strokeWidth="1.5">
                    <circle cx={x} cy={y} r="6" />
                    <path d={`M${x - 4} ${y + 5}h8l2 11h-12z`} />
                  </g>
                ))}
              </svg>
              {/* The player's own log, laid on its side. A longer log is a wider one. */}
              <div
                className="absolute left-1/2 top-[45px] w-[150px] h-[250px] pointer-events-none"
                style={{ transform: `translate(-50%, -50%) rotate(90deg) scale(${Math.min(1.15, Math.max(0.7, lengthCm / 48))})` }}
              >
                <RotatableSpecimenStage mealProfile={meal} variant="display" className="w-full h-full" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div role="status" className="mt-2.5 min-h-[50px] text-center">
        <h2 className="name-treatment text-lg sm:text-xl leading-tight">{heading}</h2>
        <p className="mt-1 text-[13px] font-mono font-bold text-[#5c4a40] tabular-nums">{line}</p>
      </div>

      <div className="mt-2 flex gap-2.5">
        <button
          type="button"
          onClick={onDone}
          className="plaque-btn flex-1 min-h-[48px] px-5 rounded-xl font-bold text-sm text-[#2b211c] cursor-pointer"
        >
          Skip ceremony
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute sound' : 'Turn sound on'}
          className="plaque-btn min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-[#2b211c] cursor-pointer"
        >
          {soundEnabled ? <Volume2Icon className="w-5 h-5" /> : <VolumeXIcon className="w-5 h-5" />}
        </button>
      </div>
    </section>
  );
};
