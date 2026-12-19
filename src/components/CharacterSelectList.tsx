import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { ComposedMealProfile, PlayerSkinId } from '../types/game';
import { PLAYER_SKINS, getPlayerSkin } from '../utils/gameData';
import { getAssProfile } from '../utils/assEngine';
import { CharacterPortraitCircle } from './GameIcons';

interface CharacterSelectListProps {
  playerSkinId: PlayerSkinId;
  onSelectPlayerSkin: (skinId: PlayerSkinId) => void;
  mealProfile?: ComposedMealProfile;
}

export const CharacterSelectList: React.FC<CharacterSelectListProps> = ({
  playerSkinId,
  onSelectPlayerSkin
}) => {
  const activeSkin = getPlayerSkin(playerSkinId);
  const activeAss = getAssProfile(activeSkin.id);

  return (
    <div
      role="radiogroup"
      aria-label="Pick your fighter roster"
      className="tile-grime-surface relative rounded-3xl border-2 border-[#5c7369] p-3.5 sm:p-4 shadow-[inset_0_3px_12px_rgba(43,33,28,0.12)] overflow-hidden space-y-4"
    >
      {/* Subtle Dusty Mint & Cream Grime Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, transparent 56%, rgba(88, 72, 54, 0.14) 100%), radial-gradient(circle at 86% 16%, rgba(154, 122, 86, 0.11) 0%, transparent 28%)'
        }}
      />

      {/* 1. Arcade Fighting-Game Header */}
      <div className="relative z-10 text-center space-y-1 pt-0.5">
        <h3
          className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight leading-none"
          style={{
            color: '#e97767',
            WebkitTextStroke: '1.5px #2b211c',
            textShadow: '0 3px 0 #2b211c, 0 6px 14px rgba(43, 33, 28, 0.18)'
          }}
        >
          Pick Your Fighter
        </h3>
        <p className="text-[11px] font-mono font-bold text-[#4a3a31]">
          {PLAYER_SKINS.length} Playable Contenders · Pick Your Throne Champion
        </p>
      </div>

      {/* 2. P1 Active Fighter Spotlight Card (No Ass Preview — Surprise Reveal in Bout!) */}
      <div className="relative z-10 venue-cream-card rounded-2xl border-2 border-[#4a392e] p-3.5 sm:p-4 shadow-[0_4px_0_#d5c3a6,0_10px_20px_rgba(43,33,28,0.12)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="relative shrink-0">
              <CharacterPortraitCircle
                skinId={activeSkin.id}
                className="w-16 h-16 sm:w-[76px] sm:h-[76px] border-[2.5px] border-[#2b211c]"
              />
              <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#e97767] border-2 border-[#2b211c] text-[10px] font-mono font-black text-[#231714] leading-none shadow-xs">
                P1
              </span>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <h4 className="text-lg sm:text-xl font-display font-bold text-[#2b211c] leading-tight">
                  {activeSkin.name}
                </h4>
                <span className="text-[11px] font-mono font-bold text-[#6c5548]">
                  {activeSkin.demographic}
                </span>
              </div>
              <p className="text-xs text-[#4a3a31] leading-relaxed">
                {activeSkin.bio}
              </p>
              <div className="pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                <span className="font-black text-[#a84234] uppercase tracking-tight">
                  {activeAss.gameplay.playstyleTitle}:
                </span>
                <span className="font-semibold text-[#2b211c]">
                  {activeAss.gameplay.playstyleSummary}
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0 sm:max-w-[175px] rounded-xl bg-[#f4ead8] border border-[#c7b396] px-3 py-2 flex items-center gap-2 text-[11px] font-mono font-semibold text-[#5c4a40]">
            <Sparkles className="w-4 h-4 text-[#c2633a] shrink-0" />
            <span>Throne surprise revealed when you enter a bout.</span>
          </div>
        </div>
      </div>

      {/* 3. Fighting-Game Arcade Roster Grid (9 Active Challengers + 3 Upcoming Mystery Slots) */}
      <div className="relative z-10 grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5">
        {PLAYER_SKINS.map((skin) => {
          const isSelected = playerSkinId === skin.id;

          return (
            <button
              key={skin.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectPlayerSkin(skin.id)}
              className={`venue-cream-card relative rounded-2xl p-2 sm:p-2.5 text-center transition-all cursor-pointer active:scale-[0.97] flex flex-col items-center justify-between gap-1.5 min-h-[118px] sm:min-h-[126px] ${
                isSelected
                  ? 'border-[2.5px] border-[#d96152] ring-4 ring-[#f6e59d]/90 shadow-[0_0_20px_rgba(233,119,103,0.45),0_4px_0_#a84234] -translate-y-0.5'
                  : 'border-2 border-[#6e5849]/85 hover:border-[#d96152] hover:-translate-y-0.5'
              }`}
            >
              {/* Top Corner Arcade Selection Indicator */}
              {isSelected ? (
                <>
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2b211c] text-[#f6e59d] text-[9px] font-mono font-black leading-none z-20">
                    P1
                  </span>
                  <span
                    aria-label="Selected"
                    className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#e97767] border border-[#2b211c] text-[#231714] flex items-center justify-center z-20 shadow-xs"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                </>
              ) : (
                <>
                  {(skin.id === 'br0d1e' ||
                    skin.id === 'jace' ||
                    skin.id === 'nigel') && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#f6e59d] border border-[#5a463a] text-[#2b211c] text-[8.5px] font-mono font-black leading-none z-20">
                      NEW
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full border border-[#bfa98e] bg-[#fffaf0]/85 z-10"
                  />
                </>
              )}

              {/* Clean Character Portrait (No Ass Preview) */}
              <div className="relative mt-1 flex items-center justify-center">
                <CharacterPortraitCircle
                  skinId={skin.id}
                  className={`w-14 h-14 sm:w-16 sm:h-16 transition-transform ${
                    isSelected ? 'scale-105 border-[#2b211c]' : ''
                  }`}
                />
              </div>

              {/* Fighter Name & Demographic */}
              <div className="w-full min-w-0 pt-0.5">
                <div className="text-[12px] sm:text-[13px] font-display font-bold text-[#2b211c] leading-tight truncate">
                  {skin.name}
                </div>
                <div className="text-[9.5px] font-mono font-semibold text-[#6c5548] truncate mt-0.5">
                  {skin.demographic}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
