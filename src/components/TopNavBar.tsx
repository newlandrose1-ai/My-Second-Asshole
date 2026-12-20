import React from 'react';
import { Volume2, VolumeX, HelpCircle, Trophy } from 'lucide-react';
import { GameState } from '../types/game';

interface TopNavBarProps {
  gameState: GameState;
  onGoHome: () => void;
  onOpenHelp: () => void;
  onOpenRecords: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

const PAGE_LABELS: Partial<Record<GameState, string>> = {
  TITLE_MENU: 'Pick Your Challenger',
  CHARACTER_SELECT: 'Pick Your Challenger',
  SELECT_DIET: 'Fast Food Menu',
  TOURNAMENT_LADDER: 'World Map',
  PLAYING: 'In Stall',
  ROUND_SUMMARY: 'Results',
  TOURNAMENT_WIN: 'Champion'
};

export const TopNavBar: React.FC<TopNavBarProps> = ({
  gameState,
  onGoHome,
  onOpenHelp,
  onOpenRecords,
  soundEnabled,
  onToggleSound
}) => {
  const pageLabel = PAGE_LABELS[gameState] || 'Pick Your Challenger';

  return (
    <header className="sticky top-0 z-40 bg-[#faf3e6]/95 backdrop-blur-md border-b border-[#9b8471]/60 shadow-[0_2px_10px_rgba(59,44,34,0.08)]">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 px-3 sm:px-5 h-12">
        {/* Left: Brand Wordmark + Active Flow Step */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            title="Back to Stall Intro"
            className="flex items-center gap-2 text-[14px] sm:text-lg font-display font-bold tracking-tight text-[#2b211c] hover:text-[#b45345] whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[40px]"
          >
            <img
              src="/assets/aistudio/download_49_e5e4ffd5.png"
              alt=""
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg shrink-0 shadow-xs"
            />
            <span className="truncate max-w-[156px] sm:max-w-none">My Second Asshole</span>
          </button>

          <span className="hidden md:inline-flex items-center text-xs font-mono text-[#7c695d] whitespace-nowrap">
            <span className="mr-2 opacity-50">/</span>
            <span className="font-bold text-[#4a3931]">{pageLabel}</span>
          </span>
        </div>

        {/* Right: Quiet Utility Controls (Records, Rules, Mute) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenRecords}
            aria-label="Records and badges"
            title="Records & Badges"
            className="min-h-[34px] px-2.5 sm:px-3 bg-[#f5efe0] hover:bg-[#ebe1ca] border border-[#bfa98e] text-xs font-bold text-[#3f3027] rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#8a6a38] shrink-0" />
            <span className="hidden sm:inline">Records</span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Rules and controls"
            title="Rules & Controls"
            className="min-h-[34px] px-2.5 sm:px-3 bg-[#eee9f4] hover:bg-[#e1d9ec] border border-[#afa3bf] text-xs font-bold text-[#3a3145] rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#5a4b6c] shrink-0" />
            <span className="hidden sm:inline">Rules</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title={soundEnabled ? 'Mute [M]' : 'Unmute [M]'}
            className="w-8.5 h-8.5 flex items-center justify-center bg-[#e3efe9] hover:bg-[#cfe2d9] border border-[#92aba0] text-[#2b211c] rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#2b211c]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#7c695d]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
