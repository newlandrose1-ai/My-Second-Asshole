import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    /** Tells the loading screen in index.html that the game has started. */
    __msaBooted?: boolean;
  }
}

createRoot(document.getElementById('root')!).render(<App />);

requestAnimationFrame(() => {
  window.__msaBooted = true;
  // The loading screen adds ?v= when it has to force a fresh copy. Tidy it away.
  const url = new URL(window.location.href);
  if (url.searchParams.has('v')) {
    url.searchParams.delete('v');
    history.replaceState(null, '', url.toString());
  }
});
