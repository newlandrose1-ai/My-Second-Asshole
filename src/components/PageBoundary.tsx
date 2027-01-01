import { Component, Suspense, type ReactNode } from 'react';

export const PageLoading = ({ label = 'Loading…' }: { label?: string }) => (
  <div
    role="status"
    aria-live="polite"
    className="rounded-xl border-2 border-[#c9973f] bg-[#fffaf0] px-5 py-3 font-display font-bold text-[#5c4206] shadow-[0_4px_0_rgba(74,46,32,0.22)] animate-panel-pop"
  >
    ◆ {label}
  </div>
);

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: unknown;
}

// Shows a reload card instead of a blank page when a screen crashes or fails to download.
export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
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

export const PageBoundary = ({
  fallback,
  children,
  resetKey
}: {
  fallback: ReactNode;
  children: ReactNode;
  resetKey?: unknown;
}) => (
  <ErrorBoundary resetKey={resetKey}>
    <Suspense fallback={fallback}>{children}</Suspense>
  </ErrorBoundary>
);
