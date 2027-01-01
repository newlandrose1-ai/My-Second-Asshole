/**
 * Runs a canvas draw loop only while the canvas can be seen. It stops when the
 * tab is hidden or the canvas is scrolled away, and carries on from where it was,
 * so a phone isn't burning battery on a turd nobody is looking at.
 *
 * onResume gets how long it was stopped, in ms, so clocks can be shifted to match.
 * Returns a function that stops the loop for good.
 */
export function runWhileVisible(
  canvas: HTMLCanvasElement,
  draw: (now: number) => void,
  onResume?: (pausedMs: number) => void
): () => void {
  let stopped = false;
  let onScreen = true;
  let frameId: number | null = null;
  let pausedAt: number | null = null;

  const canRun = () => !stopped && onScreen && !document.hidden;

  const queue = () => {
    if (frameId === null && canRun()) frameId = requestAnimationFrame(tick);
  };

  const tick = (now: number) => {
    frameId = null;
    if (!canRun()) {
      pause();
      return;
    }
    draw(now);
    queue();
  };

  const pause = () => {
    if (pausedAt === null) pausedAt = performance.now();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  };

  const resume = () => {
    if (pausedAt !== null && canRun()) {
      onResume?.(performance.now() - pausedAt);
      pausedAt = null;
    }
    queue();
  };

  const onVisibility = () => (document.hidden ? pause() : resume());
  document.addEventListener('visibilitychange', onVisibility);

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
        if (onScreen) resume();
        else pause();
      },
      { rootMargin: '80px' }
    );
    observer.observe(canvas);
  }

  queue();

  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onVisibility);
    observer?.disconnect();
    if (frameId !== null) cancelAnimationFrame(frameId);
  };
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
