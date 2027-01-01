import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/PageBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

requestAnimationFrame(() => {
  // Tells the watchdog in index.html that the game started.
  (window as Window & { __msaBooted?: boolean }).__msaBooted = true;
  // The watchdog can reload with ?v=... to dodge a stale cache. Tidy it out of the address bar.
  const url = new URL(window.location.href);
  if (url.searchParams.has('v')) {
    url.searchParams.delete('v');
    history.replaceState(null, '', url.toString());
  }
});
