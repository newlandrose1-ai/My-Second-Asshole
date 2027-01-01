import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight } from 'lucide-react';
import { SnipRecord } from '../types/game';
import { sounds } from '../utils/audio';
import { CrownGoldIcon } from './GameIcons';
import { useDialogFocus } from '../utils/useDialogFocus';

interface ScoreRevealCardModalProps {
  playerRecord: SnipRecord | null;
  onRetry: () => void;
  onMainMenu: () => void;
}

export const ScoreRevealCardModal: React.FC<ScoreRevealCardModalProps> = ({
  playerRecord,
  onRetry,
  onMainMenu
}) => {
  const precisionTarget = playerRecord?.precisionTargetCm ?? 26;
  const precisionError =
    playerRecord?.precisionErrorCm ?? Math.abs((playerRecord?.lengthCm || 0) - precisionTarget);
  const precisionPassed = Boolean(playerRecord?.precisionPassed) && !playerRecord?.snapped;
  const isGoldenAscended = Boolean(playerRecord?.goldenAscended);

  let grade = 'C';
  if (playerRecord?.snapped) grade = 'F';
  else if (isGoldenAscended || precisionError <= 0.3) grade = 'S+';
  else if (precisionError <= 0.8) grade = 'A+';
  else if (precisionError <= 1.8) grade = 'A';
  else if (precisionPassed) grade = 'B';

  useEffect(() => {
    if (isGoldenAscended) {
      sounds.playTranscendentChoir();
    } else if (precisionPassed) {
      sounds.playFanfare();
    }
    if (precisionPassed || isGoldenAscended) {
      try {
        confetti({
          particleCount: isGoldenAscended ? 110 : 70,
          spread: 75,
          origin: { y: 0.6 },
          disableForReducedMotion: true
        });
      } catch {
        // ignore
      }
    }
  }, [precisionPassed, isGoldenAscended]);

  const panelRef = useDialogFocus(Boolean(playerRecord));
  if (!playerRecord) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Score reveal"
      className="modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-4 sm:pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="card-frame card-frame-hero modal-scale-in max-w-md w-full p-5 sm:p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto overscroll-contain text-[var(--ink-espresso)] outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="type-label text-[var(--frame-red)] inline-flex items-center gap-1">
              {playerRecord?.snapped ? (
                'Snapped'
              ) : isGoldenAscended ? (
                <>
                  <CrownGoldIcon className="w-3.5 h-3.5" />
                  <span>24K Gold Top 10%</span>
                </>
              ) : precisionPassed ? (
                'Target Cleared'
              ) : (
                'Missed'
              )}
            </div>
            <h2 className="type-score-total text-[clamp(30px,9vw,52px)] whitespace-nowrap text-foil-gold text-foil-gold--shimmer">
              {playerRecord?.totalPoints?.toLocaleString() || 0} pts
            </h2>
          </div>

          <div
            className={`w-14 h-14 shrink-0 text-2xl font-display ${
              isGoldenAscended
                ? 'seal-gold'
                : precisionPassed
                ? 'seal-butter'
                : 'seal-cream'
            }`}
          >
            {grade}
          </div>
        </div>

        <div className="cream-row grid grid-cols-3 divide-x divide-[var(--frame-gold)] py-2.5 text-center text-xs">
          <div>
            <span className="type-label block">Target</span>
            <span className="type-mono text-sm">{precisionTarget.toFixed(1)} cm</span>
          </div>
          <div>
            <span className="type-label block">Yours</span>
            <span className="type-mono text-sm">{(playerRecord?.lengthCm || 0).toFixed(1)} cm</span>
          </div>
          <div>
            <span className="type-label block">Delta</span>
            <span
              className={`type-mono text-sm ${
                precisionPassed ? 'text-[var(--semantic-good)]' : 'text-[var(--semantic-bad)]'
              }`}
            >
              ±{precisionError.toFixed(2)} cm
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="plaque-btn-coral flex-1 min-w-0 min-h-[48px] px-4 rounded-xl font-display font-bold flex items-center justify-center gap-1.5 transition-transform cursor-pointer text-base focus-gold"
          >
            <span className="truncate">Next Target</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="btn-secondary-cream min-h-[48px] px-4 text-xs focus-gold shrink-0"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
