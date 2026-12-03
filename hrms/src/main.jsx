import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { api } from './data/api.js';

// Supabase puts recovery / confirmation tokens in the URL hash, which HashRouter also uses.
// Let Supabase read them first, then hand the router a clean "#/".
const hash = window.location.hash;
const recovery = /type=recovery/.test(hash);
const authError = /error_description=([^&]+)/.exec(hash)?.[1];

api.init().catch(() => {}).finally(() => {
  if (/access_token=|error_description=|type=(recovery|signup)/.test(window.location.hash)) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/');
  }
  createRoot(document.getElementById('root')).render(
    <StrictMode><App initialRecovery={recovery} initialAuthError={authError ? decodeURIComponent(authError.replace(/\+/g, ' ')) : null} /></StrictMode>,
  );
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
