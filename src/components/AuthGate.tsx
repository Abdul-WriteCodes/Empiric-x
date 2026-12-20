'use client';
// Guards /app. Signed-out visitors are sent to the landing page, where the sign-in pop-up lives (see AuthModal.tsx),
// and signing out always ends on the landing page.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { setSessionHint } from '@/lib/sessionHint';

type Auth = { email: string; signOut: () => Promise<void> };
const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthGate>');
  return ctx;
}

type Status = 'loading' | 'out' | 'in';

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [email, setEmail] = useState('');
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user: { email: string } };
          setEmail(data.user.email);
          setStatus('in');
        } else setStatus('out');
      } catch {
        if (active) setStatus('out');
      }
    })();
    return () => { active = false; };
  }, []);

  // No valid session (never signed in, or it expired): go to the landing page and open the pop-up there.
  useEffect(() => {
    if (status !== 'out') return;
    setSessionHint(false); // the session is gone, so the landing page must not claim otherwise
    window.location.replace('/?login=1');
  }, [status]);

  const signOut = useCallback(async () => {
    setLeaving(true);
    setSessionHint(false);
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { /* cookie is cleared server-side on success; ignore network errors */ }
    window.location.replace('/'); // straight to the landing page, not back into /app
  }, []);

  if (status !== 'in' || leaving) return <div className="auth-loading">{leaving ? 'Signing out…' : 'Loading EmpiricX…'}</div>;
  return <AuthContext.Provider value={{ email, signOut }}>{children}</AuthContext.Provider>;
}
