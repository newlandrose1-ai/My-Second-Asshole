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
      color: 'bg-[#d97706]'
    },
    {
      label: 'Grip',
      pct: clamp(((gp.tensileStrengthMult - 0.85) / 0.4) * 100),
      val: `${gp.tensileStrengthMult.toFixed(2)}x`,
      color: 'bg-[#059669]'
    },
    {
      label: 'Power',
      pct: clamp(((gp.bonusWeightMult - 0.85) / 0.35) * 100),
      val: `${gp.bonusWeightMult.toFixed(2)}x`,
      color: 'bg-[#b45345]'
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
      className={`tile-grime-surface relative rounded-3xl border-2 border-[#5c7369] shadow-[inset_0_3px_14px_rgba(43,33,28,0.12),0_12px_28px_rgba(43,33,28,0.1)] overflow-hidden ${
        isStandalonePage ? 'max-w-6xl mx-auto w-full p-3.5 sm:p-5 space-y-4' : 'p-3.5 sm:p-4 space-y-4'
      }`}
    >
      {/* Subtle Tile Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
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
              className="plaque-btn min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#2b211c] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Stall</span>
            </button>
          )}
          <div className="min-w-0">
            <h1
              className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight leading-none truncate"
              style={{
                color: '#e97767',
                WebkitTextStroke: '1.3px #2b211c',
                textShadow: '0 2.5px 0 #2b211c'
              }}
            >
              Pick Your Challenger
            </h1>
            <p className="text-[11px] sm:text-xs font-mono font-bold text-[#4a3a31] mt-1">
              Step 1 of 3 · {PLAYER_SKINS.length} Fighters Ready
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#6c5548]">
          <span className="font-black text-[#2b211c]">1. Fighter</span>
          <span aria-hidden="true" className="opacity-45">
            /
          </span>
          <span>2. Fast Food</span>
          <span aria-hidden="true" className="opacity-45">
            /
          </span>
          <span>3. Map</span>
        </div>
      </div>

      {/* 2. P1 Active Challenger Spotlight Panel */}
      <div className="relative z-10 venue-cream-card rounded-2xl border-2 border-[#3f3128] p-3.5 sm:p-4 shadow-[0_4px_0_#d5c3a6]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Portrait + Bio */}
          <div className="md:col-span-7 flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="relative shrink-0">
              <div
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-[3px] border-[#2b211c] bg-[#f4ead8] flex items-center justify-center shadow-[0_4px_0_#c4b092] overflow-hidden"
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
                <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#2b211c] leading-tight">
                  {activeSkin.name}
                </h2>
                <span className="text-xs font-mono font-bold text-[#6c5548]">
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
                <span aria-hidden="true" className="text-[#9b8471]">
                  ·
                </span>
                <span className="font-semibold text-[#2b211c]">
                  {activeAss.gameplay.playstyleSummary}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Arcade Fighting-Game Stat Bars */}
          <div className="md:col-span-5 grid grid-cols-2 gap-x-4 gap-y-2.5 pt-2 md:pt-0 border-t md:border-t-0 md:border-l border-[#d8c8af] md:pl-4">
            {statBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="font-bold text-[#4a3a31]">{bar.label}</span>
                  <span className="font-black text-[#2b211c]">{bar.val}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#e6d9c3] border border-[#b5a085] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${bar.color}`}
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Classic Arcade Fighting-Game Character Grid (All 12 Challengers Straight Away!) */}
      <div className="relative z-10 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-2.5">
        {PLAYER_SKINS.map((skin, idx) => {
          const isSelected = playerSkinId === skin.id;

          return (
            <button
              key={skin.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelectTile(skin.id)}
              className={`group relative rounded-xl p-2 sm:p-2.5 text-center transition-all duration-100 cursor-pointer active:scale-[0.96] flex flex-col items-center justify-between gap-1.5 min-h-[112px] sm:min-h-[124px] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#e97767] ${
                isSelected
                  ? 'bg-[#fffaf0] border-[3px] border-[#d96152] ring-3 ring-[#f6e59d] shadow-[0_5px_0_#a84234,0_10px_20px_rgba(217,97,82,0.3)] -translate-y-0.5 z-10'
                  : 'bg-[#f4ead8]/95 border-2 border-[#5a463a] hover:bg-[#fffaf0] hover:border-[#d96152] hover:-translate-y-0.5 shadow-[0_3px_0_#bfa98e]'
              }`}
            >
              {/* Fighting-Game Corner Index / P1 Cursor */}
              {isSelected ? (
                <>
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#2b211c] text-[#f6e59d] text-[9px] font-mono font-black leading-none z-20">
                    P1
                  </span>
                  <span
                    aria-label="Selected"
                    className="absolute top-1 right-1 w-4.5 h-4.5 rounded-full bg-[#e97767] border border-[#2b211c] text-[#231714] flex items-center justify-center z-20"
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
              <div className="w-full min-w-0 pt-0.5 border-t border-[#d8c8af]/80">
                <div className="text-[11.5px] sm:text-[12.5px] font-display font-extrabold text-[#2b211c] leading-tight truncate">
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
          <ArrowRight className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};
