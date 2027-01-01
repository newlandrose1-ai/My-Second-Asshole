import React from 'react';
import { CircleQuestionMarkIcon, TrophyIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import type { GameState } from '../types/game';

interface TopNavBarProps {
  gameState: GameState;
  onGoHome: () => void;
  onOpenHelp: () => void;
  onOpenRecords: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  ngxOwned?: boolean;
  ngxOn?: boolean;
  onToggleNgx?: () => void;
  ngxToggleLocked?: boolean; // NGX can't be switched mid-bout
}

const PAGE_LABELS: Partial<Record<GameState, string>> = {
  CHARACTER_SELECT: 'Who — Pick Your Challenger',
  SELECT_DIET: 'Eat — Fast Food Menu',
  TOURNAMENT_LADDER: 'Where — World Map',
  PLAYING: 'Shit — In Stall',
  ROUND_SUMMARY: 'Shit — Results',
  TOURNAMENT_WIN: 'Champion'
};
export const TopNavBar: React.FC<TopNavBarProps> = ({
  gameState,
  onGoHome,
  onOpenHelp,
  onOpenRecords,
  soundEnabled,
  onToggleSound,
  ngxOwned = false,
  ngxOn = false,
  onToggleNgx,
  ngxToggleLocked = false
}) => {
  const pageLabel = PAGE_LABELS[gameState] || 'Pick Your Challenger';
  return (
    <header
      className="sticky top-0 z-40 bg-[var(--cream-panel-hi)] border-b-2 border-[var(--gold-rule)] shadow-[0_4px_0_var(--shadow-warm)]"
      style={{
        paddingTop: 'env(safe-area-inset-top)'
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 px-2 sm:px-5 h-12">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            title="Back to Stall Intro"
            aria-label="My Second Asshole — back to stall intro"
            className="flex items-center gap-2 text-[14px] sm:text-lg font-display font-bold tracking-tight name-treatment hover:text-[var(--frame-red)] whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[44px] focus-gold rounded-lg"
          >
            <img
              src="/favicon-32.png"
              alt=""
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg shrink-0 shadow-xs"
            />
            <span className="text-left text-[clamp(9px,3.05vw,11px)] leading-[1.1] sm:text-[length:inherit] sm:leading-[inherit]">
              My Second <br className="sm:hidden" />
              Asshole
            </span>
          </button>
          <span className="hidden md:inline-flex items-center type-label whitespace-nowrap">
            <span className="mr-2 opacity-50">/</span>
            <span className="font-bold text-[var(--name-brown)]">{pageLabel}</span>
          </span>
        </div>
        <div className="flex items-center gap-1 min-[480px]:gap-1.5 shrink-0">
          {ngxOwned && (
            <button
              type="button"
              onClick={onToggleNgx}
              disabled={!onToggleNgx || ngxToggleLocked}
              aria-pressed={ngxOn}
              title={
                ngxToggleLocked
                  ? 'NGX locks during a bout'
                  : ngxOn
                    ? 'Turn NGX off (NGX picks reset to defaults)'
                    : 'Turn NGX on'
              }
              className={`ngx-badge ngx-seal focus-gold transition-transform ${ngxToggleLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer active:scale-95'} ${ngxOn ? '' : 'ngx-seal-off'}`}
            >
              {'◆ NGX '}
              {ngxOn ? 'ON' : 'OFF'}
            </button>
          )}
          <a
            href="https://thefineline.io/portrait"
            target="_blank"
            rel="noopener noreferrer"
            className={`nav-chip gold-seal bg-[var(--accent-butter)] hover:bg-[var(--gold-soft)] font-black whitespace-nowrap focus-gold ${ngxOwned ? 'hidden min-[480px]:inline-flex' : ''}`}
          >
            Portrait
          </a>
          <button
            type="button"
            onClick={onOpenRecords}
            aria-label="Records and badges"
            title="Records & Badges"
            className="nav-chip whitespace-nowrap shrink-0 focus-gold"
          >
            <TrophyIcon className="w-3.5 h-3.5 text-[var(--gold-deep)] shrink-0" />
            <span className="hidden sm:inline">Records</span>
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Rules and controls"
            title="Rules & Controls"
            className="nav-chip whitespace-nowrap shrink-0 focus-gold"
          >
            <CircleQuestionMarkIcon className="w-3.5 h-3.5 text-[var(--frame-red)] shrink-0" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title={soundEnabled ? 'Mute [M]' : 'Unmute [M]'}
            className="nav-chip w-11 h-11 shrink-0 focus-gold"
          >
            {soundEnabled ? (
              <Volume2Icon className="w-3.5 h-3.5 text-[var(--ink-espresso)]" />
            ) : (
              <VolumeXIcon className="w-3.5 h-3.5 text-[var(--ink-faint)]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
