import React from 'react';

// Screens load when they're needed, so the door opens fast on a phone.
// If a deploy swaps the files out from under an open tab, retry, then reload once.

const RELOAD_KEY = 'msa_chunk_reload_at';

const isChunkError = (error: unknown): boolean => {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /chunk|dynamically imported module|importing a module script failed|failed to fetch/i.test(text);
};

export const loadWithRetry = async <T,>(load: () => Promise<T>): Promise<T> => {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return load();
  }
};

/** Reloads at most once a minute, so a broken deploy can't loop the page. */
const reloadOnce = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // no session storage: still worth one reload
  }
  window.location.reload();
  return true;
};

export const lazyScreen = <M, P extends object>(load: () => Promise<M>, pick: (module: M) => React.FC<P>) =>
  React.lazy<React.FC<P>>(async () => {
    try {
      return { default: pick(await loadWithRetry(load)) };
    } catch (error) {
      // Reloading: hang on the loading plaque until the page goes
      if (isChunkError(error) && reloadOnce()) await new Promise(() => {});
      throw error;
    }
  });

const LoadingPlaque = () => (
  <div
    role="status"
    aria-live="polite"
    className="rounded-xl border-2 border-[#c9973f] bg-[#fffaf0] px-5 py-3 font-display font-bold text-[#5c4206] shadow-[0_4px_0_rgba(74,46,32,0.22)] animate-panel-pop"
  >
    ◆ Loading…
  </div>
);

export const ScreenLoading = () => (
  <div className="w-full min-h-[320px] flex items-center justify-center">
    <LoadingPlaque />
  </div>
);
export const ModalLoading = () => (
  <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
    <LoadingPlaque />
  </div>
);
export const PanelLoading = () => (
  <div className="w-full min-h-[200px] flex items-center justify-center">
    <LoadingPlaque />
  </div>
);
export const StageLoading = () => (
  <div className="absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-[#c9973f] bg-[#f3e9d2]">
    <LoadingPlaque />
  </div>
);

interface BoundaryProps {
  resetKey?: unknown;
  children?: React.ReactNode;
}

export class ScreenErrorBoundary extends React.Component<BoundaryProps, { error: unknown }> {
  declare props: BoundaryProps;
  declare setState: (state: { error: unknown }) => void;
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-[240px] w-full items-center justify-center p-4" role="alert">
        <div className="card-frame max-w-sm rounded-xl bg-[#fffaf0] px-6 py-5 text-center">
          <p className="font-display text-lg font-bold text-[#6e1f14]">◆ That page didn't load</p>
          <p className="mt-2 text-sm font-semibold text-[#5c4a40]">
            A fresh version may have just landed. Reload to pick it up — your progress is saved on this device.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="btn-secondary-cream min-h-[44px] rounded-lg px-5 py-2 font-display font-bold"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary-coral min-h-[44px] rounded-lg px-5 py-2 font-display font-bold"
            >
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export const LazyScreen: React.FC<BoundaryProps & { fallback: React.ReactNode }> = ({ fallback, resetKey, children }) => (
  <ScreenErrorBoundary resetKey={resetKey}>
    <React.Suspense fallback={fallback}>{children}</React.Suspense>
  </ScreenErrorBoundary>
);
