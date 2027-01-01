import React, { useRef } from 'react';
import { ShieldCheckIcon, XIcon } from 'lucide-react';
import { useDialogFocus } from '../utils/useDialogFocus';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, !!isOpen, onClose);
  return isOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Controls"
      onClick={(n) => {
        if (n.target === n.currentTarget) {
          onClose();
        }
      }}
      className="modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-4 sm:pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="card-frame modal-scale-in max-w-md w-full p-5 sm:p-6 text-[var(--ink-espresso)] space-y-3.5 my-auto max-h-[90dvh] overflow-y-auto overscroll-contain outline-none"
      >
        <div className="flex items-center justify-between pb-2 gold-rule">
          <h3 className="type-card-name">Controls</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls"
            className="chip-cream-gold focus-gold"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-2 text-xs">
          {[
            {
              key: 'Space / Hold Push',
              desc: 'Extend specimen. Watch cheek blush & tremor.'
            },
            {
              key: 'F / Fart',
              desc: 'Gas boost + cool down strained cheeks.'
            },
            {
              key: 'S / Smack',
              desc: 'Tap cheeks for bonus points or risk dropping.'
            },
            {
              key: 'Enter / Snip',
              desc: 'Clean cut before water or snapping.'
            }
          ].map((item) => (
            <div
              key={item.key}
              className="cream-row px-3 py-2.5 flex items-baseline justify-between gap-3 min-w-0"
            >
              <span className="type-mono text-[var(--frame-red)] shrink-0">{item.key}</span>
              <span className="text-[var(--ink-soft)] font-semibold text-right min-w-0 [overflow-wrap:anywhere]">
                {item.desc}
              </span>
            </div>
          ))}
        </div>
        <div className="cream-row cream-row-alt p-3 text-[11px] flex items-start gap-2">
          <ShieldCheckIcon className="w-4 h-4 text-[var(--semantic-good)] shrink-0 mt-0.5" />
          <span>
            Clean Snip before touching water locks your length, mass, and quality. In tournament bouts, the
            judges score your specimen after you flush — guest judges can raise the maximum.
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="plaque-btn-coral sticky bottom-0 w-full min-h-[48px] rounded-xl font-display font-bold text-base transition-transform cursor-pointer focus-gold"
        >
          Back
        </button>
      </div>
    </div>
  ) : null;
};
