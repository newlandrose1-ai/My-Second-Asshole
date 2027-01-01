import React, { useRef, useState } from 'react';
import { Trash2Icon, TrophyIcon, XIcon } from 'lucide-react';
import type { PlayerSkin, SnipRecord } from '../types/game';
import { QUALITY_ACHIEVEMENTS } from '../utils/gameData';
import { useDialogFocus } from '../utils/useDialogFocus';
import { AchievementIcon, CharacterPortraitCircle, CrownGoldIcon, MealIcon, QualityTierIcon } from './GameIcons';

interface HallOfFameModalProps {
  isOpen: boolean;
  onClose: () => void;
  bestRecords: SnipRecord[];
  tournamentsWon: number;
  unlockedAchievementIds?: string[];
  onClearRecords: () => void;
  activeSkin?: PlayerSkin;
  onEditLoadout?: () => void;
}

export const HallOfFameModal: React.FC<HallOfFameModalProps> = ({
  isOpen,
  onClose,
  bestRecords,
  tournamentsWon,
  unlockedAchievementIds = [],
  onClearRecords,
  activeSkin,
  onEditLoadout
}) => {
  const [activeTab, setActiveTab] = useState<'records' | 'achievements'>('records');
  const [confirmingClear, setConfirmingClear] = useState(false);
  const handleClose = () => {
    setConfirmingClear(false);
    onClose();
  };
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, !!isOpen, handleClose);
  if (!isOpen) return null;
  const longestLog = bestRecords.length ? Math.max(...bestRecords.map((r) => r.lengthCm)) : 0;
  const heaviestLog = bestRecords.length ? Math.max(...bestRecords.map((r) => r.weightGrams)) : 0;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile and records"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
      className="modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-4 sm:pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="card-frame modal-scale-in max-w-lg w-full p-5 sm:p-6 text-[var(--ink-espresso)] space-y-3.5 my-auto max-h-[90dvh] overflow-y-auto overscroll-contain outline-none"
      >
        <div className="flex items-center justify-between pb-2 gold-rule">
          <div className="flex items-center gap-2">
            <TrophyIcon className="w-5 h-5 text-[var(--gold-deep)]" />
            <h3 className="type-card-name">{'Profile & Records'}</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close records"
            className="chip-cream-gold focus-gold"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        {activeSkin && (
          <div className="cream-row flex items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CharacterPortraitCircle skinId={activeSkin.id} className="w-11 h-11 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm name-treatment truncate">{activeSkin.name}</div>
                <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                  {activeSkin.demographic}
                </div>
              </div>
            </div>
            {onEditLoadout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditLoadout();
                }}
                className="btn-secondary-cream px-3 text-xs shrink-0 focus-gold"
              >
                Switch
              </button>
            )}
          </div>
        )}
        <div className="cream-row grid grid-cols-3 divide-x divide-[var(--frame-gold)] text-center py-1.5">
          <div>
            <span className="type-label block">Longest</span>
            <span className="type-mono text-base text-[var(--frame-red)]">
              {longestLog.toFixed(1)}
              {' cm'}
            </span>
          </div>
          <div>
            <span className="type-label block">Heaviest</span>
            <span className="type-mono text-base text-[var(--semantic-good)]">
              {Math.round(heaviestLog)}
              {' g'}
            </span>
          </div>
          <div>
            <span className="type-label block">Titles</span>
            <span className="type-mono text-base">{tournamentsWon}</span>
          </div>
        </div>
        <div className="flex gold-rule gap-4 text-xs font-mono font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            aria-pressed={activeTab === 'records'}
            className={`min-h-[44px] px-1 pb-2 border-b-2 transition-colors cursor-pointer focus-gold rounded-t-lg ${activeTab === 'records' ? 'border-[var(--frame-red)] text-[var(--frame-red)]' : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-espresso)]'}`}
          >
            Runs ({bestRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('achievements')}
            aria-pressed={activeTab === 'achievements'}
            className={`min-h-[44px] px-1 pb-2 border-b-2 transition-colors cursor-pointer focus-gold rounded-t-lg ${activeTab === 'achievements' ? 'border-[var(--frame-red)] text-[var(--frame-red)]' : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-espresso)]'}`}
          >
            Badges ({unlockedAchievementIds.length}/{QUALITY_ACHIEVEMENTS.length})
          </button>
        </div>
        {activeTab === 'records' && (
          <div className="max-h-56 overflow-y-auto overscroll-contain space-y-2 pr-1">
            {bestRecords.length === 0 ? (
              <div className="py-6 text-center text-xs font-semibold text-[var(--ink-muted)]">
                No runs logged yet.
              </div>
            ) : (
              bestRecords.slice(0, 10).map((rec, i) => (
                <div
                  key={i}
                  className="cream-row cv-row flex items-center justify-between gap-2 px-3 py-2.5 text-xs type-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[var(--ink-faint)] font-bold">#{i + 1}</span>
                    {(rec.mealMainId || rec.dietId) && (
                      <MealIcon
                        mealId={rec.mealMainId || rec.dietId || 'oat_brioche'}
                        className="w-4 h-4 shrink-0"
                      />
                    )}
                    <span className="font-extrabold text-[var(--ink-espresso)]">
                      {rec.lengthCm.toFixed(1)}
                      {' cm'}
                    </span>
                    <span className="text-[var(--ink-muted)]">{Math.round(rec.weightGrams)}g</span>
                    <QualityTierIcon tier={rec.qualityTier || 'smooth'} className="w-4 h-4 shrink-0" />
                    {rec.goldenAscended && <CrownGoldIcon className="w-4 h-4 shrink-0" />}
                  </div>
                  <div className="font-extrabold text-[var(--frame-red)] shrink-0">
                    {rec.totalPoints}
                    {' pts'}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
        {activeTab === 'achievements' && (
          <div className="max-h-56 overflow-y-auto overscroll-contain space-y-2 pr-1">
            {QUALITY_ACHIEVEMENTS.map((ach) => {
              const isUnlocked = unlockedAchievementIds.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`cv-row px-3 py-2.5 rounded-2xl border-2 flex items-center gap-2.5 text-xs ${isUnlocked ? 'bg-[var(--accent-butter)] border-[var(--frame-gold)]' : 'bg-[var(--cream-panel-hi)] border-[var(--frame-gold)]/60 opacity-70'}`}
                >
                  <AchievementIcon id={ach.id} className="w-6 h-6 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[var(--ink-espresso)] [overflow-wrap:anywhere]">
                      {ach.name}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] [overflow-wrap:anywhere]">
                      {ach.description}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="sticky bottom-0 z-10 bg-[var(--cream-field)] pt-2 pb-1 gold-rule-top flex flex-wrap items-center justify-between gap-2">
          {bestRecords.length > 0 && !confirmingClear && (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="text-xs font-bold text-[var(--semantic-bad)] flex items-center gap-1 cursor-pointer min-h-[44px] px-2 rounded-lg focus-gold"
            >
              <Trash2Icon className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
          {bestRecords.length > 0 && confirmingClear && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="basis-full text-[11px] font-semibold text-[var(--ink-muted)]">
                Clears local records only — Portrait records, titles and ladder progress survive.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearRecords();
                  setConfirmingClear(false);
                }}
                className="btn-primary-coral min-h-[44px] px-3 text-xs focus-gold"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="btn-secondary-cream px-2.5 text-xs focus-gold"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setConfirmingClear(false);
              onClose();
            }}
            className="btn-secondary-cream ml-auto px-5 text-xs focus-gold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
