// A tiny "this browser has a signed-in session" hint, so the landing page shows the right buttons on the very
// first paint instead of flashing "Start free / Log in" and then switching to "Open workspace".
// It is only a UI hint: the real session check still runs afterwards and corrects it. It grants nothing.
const KEY = 'ex-session';

export function setSessionHint(on: boolean) {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* storage blocked: fine */ }
  try { if (on) document.documentElement.dataset.session = '1'; else delete document.documentElement.dataset.session; } catch { /* no document */ }
}

export function hasSessionHint(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

// Runs in <head> before first paint (see app/layout.tsx). Keep it tiny and dependency-free.
export const SESSION_HINT_SCRIPT =
  "try{if(localStorage.getItem('ex-session')==='1')document.documentElement.dataset.session='1'}catch(e){}";
