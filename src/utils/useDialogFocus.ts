import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Pop-up keyboard manners: focus moves in when it opens, Tab stays inside it,
 * Escape closes it (when onEscape is given), and focus goes back where it was after.
 * Put the returned ref on the pop-up's panel along with tabIndex={-1}.
 */
export const useDialogFocus = (isOpen: boolean, onEscape?: () => void) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!isOpen) return;
    const cameFrom = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscapeRef.current) {
        e.preventDefault();
        // Stop here, so the game's own Escape doesn't also close what's underneath
        e.stopPropagation();
        onEscapeRef.current();
        return;
      }
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !panel) return;
      const stops = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      cameFrom?.focus?.();
    };
  }, [isOpen]);

  return panelRef;
};
