import React, { useEffect } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { ComposedMealProfile, PlayerSkinId } from '../types/game';
import { PLAYER_SKINS, getPlayerSkin } from '../utils/gameData';
import { getAssProfile } from '../utils/assEngine';
import { sounds, triggerHaptic } from '../utils/audio';
import { CharacterPortraitCircle } from './GameIcons';

interface CharacterSelectListProps {
  playerSkinId: PlayerSkinId;
  onSelectPlayerSkin: (skinId: PlayerSkinId) => void;
  mealProfile?: ComposedMealProfile;
  /** When provided, renders as the full-screen arcade roster page with header, flow steps, and Lock-In CTA */
  onConfirm?: () => void;
  onBack?: () => void;
  confirmLabel?: string;
}

function fighterStatBars(skinId: PlayerSkinId) {
  const gp = getAssProfile(skinId).gameplay;
  const clamp = (v: number) => Math.max(14, Math.min(100, Math.round(v)));
  return [
    {
      label: 'Speed',
      pct: clamp(((gp.pushSpeedMult - 0.85) / 0.35) * 100),
      val: `${gp.pushSpeedMult.toFixed(2)}x`,
      color: 'bg-[#c9973f]'
    },
    {
      label: 'Grip',
      pct: clamp(((gp.tensileStrengthMult - 0.85) / 0.4) * 100),
      val: `${gp.tensileStrengthMult.toFixed(2)}x`,
      color: 'bg-[#6fae9c]'
    },
    {
      label: 'Power',
      pct: clamp(((gp.bonusWeightMult - 0.85) / 0.35) * 100),
      val: `${gp.bonusWeightMult.toFixed(2)}x`,
      color: 'bg-[#c0392b]'
    },
    {
      label: 'Gas',
      pct: clamp(((gp.fartVentMult - 0.85) / 0.4) * 100),
      val: `${gp.fartVentMult.toFixed(2)}x`,
      color: 'bg-[#0284c7]'
    }
  ];
}

export const CharacterSelectList: React.FC<CharacterSelectListProps> = ({
  playerSkinId,
  onSelectPlayerSkin,
  onConfirm,
  onBack,
  confirmLabel = 'Lock In & Open Food Menu'
}) => {
  const isStandalonePage = Boolean(onConfirm);
  const activeSkin = getPlayerSkin(playerSkinId);
  const activeAss = getAssProfile(activeSkin.id);
  const activeIndex = Math.max(
    0,
    PLAYER_SKINS.findIndex((s) => s.id === playerSkinId)
  );
  const statBars = fighterStatBars(activeSkin.id);

  // Classic fighting-game keyboard cursor movement (Arrows + Enter to confirm)
  useEffect(() => {
    if (!isStandalonePage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        const next = PLAYER_SKINS[(activeIndex + 1) % PLAYER_SKINS.length];
        onSelectPlayerSkin(next.id);
        triggerHaptic([12]);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const prev = PLAYER_SKINS[(activeIndex - 1 + PLAYER_SKINS.length) % PLAYER_SKINS.length];
        onSelectPlayerSkin(prev.id);
        triggerHaptic([12]);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        const step = window.innerWidth >= 1024 ? 6 : window.innerWidth >= 640 ? 4 : 3;
        const next = PLAYER_SKINS[(activeIndex + step) % PLAYER_SKINS.length];
        onSelectPlayerSkin(next.id);
        triggerHaptic([12]);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        const step = window.innerWidth >= 1024 ? 6 : window.innerWidth >= 640 ? 4 : 3;
        const prev = PLAYER_SKINS[(activeIndex - step + PLAYER_SKINS.length) % PLAYER_SKINS.length];
        onSelectPlayerSkin(prev.id);
        triggerHaptic([12]);
      } else if (e.code === 'Enter' && onConfirm) {
        e.preventDefault();
        sounds.playStepUnlock();
        triggerHaptic([24, 18, 35]);
        onConfirm();
      } else if (e.code === 'Escape' && onBack) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, isStandalonePage, onBack, onConfirm, onSelectPlayerSkin]);

  const handleSelectTile = (skinId: PlayerSkinId) => {
    onSelectPlayerSkin(skinId);
    sounds.playSquish();
    triggerHaptic([16]);
  };

  return (
    <div
      role="radiogroup"
      aria-label="Pick your challenger roster"
      className={`roster-panel card-frame relative overflow-hidden ${
        isStandalonePage ? 'max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-3 sm:space-y-4' : 'p-4 sm:p-5 space-y-3'
      }`}
    >
      {/* Subtle Tile Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background:
            'radial-gradient(ellipse at 50% 38%, transparent 56%, rgba(68, 56, 44, 0.14) 100%)'
        }}
      />

      {/* 1. Fighting-Game Header + Clean Step Flow */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="plaque-btn absolute left-0 top-1/2 -translate-y-1/2 min-h-[44px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Stall</span>
            </button>
          )}
          <div className="min-w-0">
            <h1
              className="name-treatment font-black leading-none text-[clamp(1.45rem,7vw,3.4rem)] px-16 sm:px-0"
              style={{
                color: '#e97767',
                WebkitTextStroke: '1.3px #2b211c',
                textShadow: '0 3px 0 #f6e59d, 0 5px 0 rgba(74,46,32,0.22)'
              }}
            >
              Pick Your Challenger
            </h1>
            <p className="relative z-10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border-2 border-[#c9973f] bg-[#fffaf0] px-2.5 sm:px-4 py-1.5 text-[10px] sm:text-xs font-mono font-bold text-[#4a3a31]">
              Step 1 of 3 · {PLAYER_SKINS.length} Fighters Ready
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 uppercase whitespace-nowrap">
          <span className="rounded-md bg-[#c0392b] border border-[#6e1f14] text-white px-2 py-0.5 shadow-[0_2px_0_#6e1f14]">1. Fighter</span>
          <span aria-hidden="true" className="hidden min-[430px]:inline">
            /
          </span>
          <span>2. Fast Food</span>
          <span aria-hidden="true" className="hidden min-[430px]:inline">
            /
          </span>
          <span>3. Map</span>
        </div>
      </div>

      {/* 2. P1 Active Challenger Spotlight Panel */}
      <div className="who-hero relative z-10 grid grid-cols-[minmax(0,36%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,38%)_minmax(0,1fr)] gap-2 sm:gap-4 items-stretch">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Portrait + Bio */}
          <div className="true">
            <div className="who-hero-diamond absolute top-1/2 -right-[7px] -translate-y-1/2 z-20 w-3 h-3 rotate-45 bg-[#c9973f] border-[1.5px] border-[#6e1f14]">
              <div
                className="who-player-tab absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#c0392b] border-2 border-[#6e1f14] px-3 py-0.5 text-[10px] sm:text-xs font-mono font-black uppercase text-white shadow-[0_2px_0_#6e1f14]"
                style={{
                  boxShadow: `0 0 0 2px ${activeSkin.accentHex}, 0 5px 0 #2b211c`
                }}
              >
                <CharacterPortraitCircle
                  skinId={activeSkin.id}
                  className="w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] border-0"
                />
              </div>
              <span className="absolute -top-2 -left-2 px-2 py-0.5 rounded-md bg-[#e97767] border-2 border-[#2b211c] text-[10px] font-mono font-black text-[#231714] leading-none">
                P1
              </span>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2 className="who-p1-name name-treatment mt-2 font-black leading-tight break-words text-[clamp(1rem,4.5vw,1.7rem)]">
                  {activeSkin.name}
                </h2>
                <span className="text-[10px] sm:text-xs font-mono font-semibold text-[#5f4a3d] truncate">
                  {activeSkin.demographic}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#4a3a31] leading-snug line-clamp-2">
                {activeSkin.bio}
              </p>
              <div className="pt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono">
                <span className="font-black text-[#a84234] uppercase">
                  {activeAss.gameplay.playstyleTitle}
                </span>
                <span aria-hidden="true" className="who-stats plaque-panel relative rounded-xl px-2.5 sm:px-4 py-3 flex flex-col min-w-0">
                  ·
                </span>
                <span className="mt-2 pt-2 border-t border-[#d8c8af] text-[10px] sm:text-xs font-mono font-semibold text-[#2b211c]">
                  {activeAss.gameplay.playstyleSummary}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Arcade Fighting-Game Stat Bars */}
          <div className="mt-auto pt-3 space-y-1.5 sm:space-y-2">
            {statBars.map((bar) => (
              <div key={bar.label} className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="font-bold text-[#4a3a31]">{bar.label}</span>
                  <span className="font-black text-[#2b211c]">{bar.val}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#e6d9c3] border border-[#b5a085] overflow-hidden">
                  <div
                    className={`absolute inset-0 origin-left rounded-[2px] transition-transform duration-300 ease-out ${bar.color}`}
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Classic Arcade Fighting-Game Character Grid (All 12 Challengers Straight Away!) */}
      <div className="relative z-10 grid grid-cols-4 lg:grid-cols-7 gap-1.5 sm:gap-2.5">
        {PLAYER_SKINS.map((skin, idx) => {
          const isSelected = playerSkinId === skin.id;

          return (
            <button
              key={skin.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelectTile(skin.id)}
              className={`who-tile roster-tile card-frame-sm group relative px-1.5 pt-4 pb-1.5 text-center transition-[transform,opacity] duration-150 [content-visibility:auto] [contain-intrinsic-size:auto_104px] sm:[contain-intrinsic-size:auto_136px] cursor-pointer active:scale-[0.96] flex flex-col items-center gap-1 min-h-[104px] sm:min-h-[136px] focus-visible:outline-none ${
                isSelected
                  ? 'midwife-secret-tile col-span-2 col-start-2 lg:col-span-1 lg:col-start-auto'
                  : 'bg-[#f4ead8]/95 border-2 border-[#5a463a] hover:bg-[#fffaf0] hover:border-[#d96152] hover:-translate-y-0.5 shadow-[0_3px_0_#bfa98e]'
              }`}
            >
              {/* Fighting-Game Corner Index / P1 Cursor */}
              {isSelected ? (
                <>
                  <span className="absolute top-1.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7665] leading-none tabular-nums z-20">
                    P1
                  </span>
                  <span
                    aria-label="Selected"
                    className="gold-seal absolute top-1 right-1 w-4.5 h-4.5 rounded-full flex items-center justify-center z-20"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                  </span>
                </>
              ) : (
                <span className="absolute top-1.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7665] leading-none tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
              )}

              {/* Framed Square-Style Challenger Icon Box */}
              <div
                className={`mt-2 w-14 h-14 sm:w-16 sm:h-16 rounded-lg border-2 flex items-center justify-center transition-transform duration-100 ${
                  isSelected
                    ? 'scale-105 border-[#2b211c] bg-[#faefd9]'
                    : 'border-[#7c6556]/70 bg-[#ede1cb] group-hover:scale-105'
                }`}
              >
                <CharacterPortraitCircle
                  skinId={skin.id}
                  className="w-12 h-12 sm:w-14 sm:h-14 border-0"
                />
              </div>

              {/* Fighter Name Plate */}
              <div className="w-full min-w-0 mt-0.5 rounded-b-[6px] border-t-2 border-[#c9973f]/70 bg-[#f7ecd2] px-0.5 py-1">
                <div className="name-treatment text-[10px] sm:text-[12.5px] leading-tight line-clamp-2 break-words">
                  {skin.name}
                </div>
                <div className="text-[9.5px] font-mono font-semibold text-[#6c5548] truncate">
                  {skin.demographic}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 4. Dominant Fighting-Game Lock-In Action */}
      {onConfirm && (
        <button
          type="button"
          onClick={() => {
            sounds.playStepUnlock();
            triggerHaptic([24, 18, 35]);
            onConfirm();
          }}
          className="relative z-10 plaque-btn-coral w-full min-h-[60px] px-6 py-3 rounded-2xl text-[#231714] font-display font-extrabold tracking-wide text-lg sm:text-xl flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.99] transition-all duration-100 shadow-[0_8px_22px_rgba(217,97,82,0.32),0_4px_0_#452923]"
        >
          <span>{confirmLabel}</span>
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
      )}
    </div>
  );
};
