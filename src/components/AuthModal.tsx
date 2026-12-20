'use client';
// Landing-page sign in / sign up pop-up (same pattern as Hevalx and Crea8it Lab).
// <AuthModalProvider> wraps the landing page; <AuthTrigger> is any button that opens the pop-up.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { hasSessionHint, setSessionHint } from '@/lib/sessionHint';
import './auth.css';

export type AuthMode = 'login' | 'register';
type Ctx = { signedIn: boolean; open: (mode: AuthMode) => void };
const AuthModalCtx = createContext<Ctx | null>(null);

function useAuthModal(): Ctx {
  const v = useContext(AuthModalCtx);
  if (!v) throw new Error('AuthTrigger must be used inside <AuthModalProvider>');
  return v;
}

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const returnFocusRef = useRef<HTMLElement | null>(null);

  // One session check on arrival: signed-in visitors get "Open workspace" instead of a login pop-up.
  // /?login=1 and /?signup=1 (sent by the app when a session is missing) open the pop-up straight away.
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const want: AuthMode | null = params.has('signup') ? 'register' : params.has('login') ? 'login' : null;
    if (want) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    (async () => {
      let ok = false;
      try { ok = (await fetch('/api/auth/me', { cache: 'no-store' })).ok; } catch { /* treat as signed out */ }
      if (!active) return;
      setSignedIn(ok);
      setSessionHint(ok); // keep the first-paint hint in step with the real session
      if (want && !ok) { setMode(want); setIsOpen(true); }
    })();
    return () => { active = false; };
  }, []);

  const open = useCallback((m: AuthMode) => {
    if (signedIn || hasSessionHint()) { router.push('/app'); return; }
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setMode(m);
    setIsOpen(true);
  }, [signedIn, router]);

  const close = useCallback(() => setIsOpen(false), []);

  return (
    <AuthModalCtx.Provider value={{ signedIn, open }}>
      {children}
      {isOpen && <Modal mode={mode} setMode={setMode} onClose={close} returnFocus={returnFocusRef} onDone={() => { setSessionHint(true); router.push('/app'); }} />}
    </AuthModalCtx.Provider>
  );
}

// Both labels are in the page; CSS shows one from the first paint, using the data-session hint on <html>.
// guestOnly hides the whole button for signed-in visitors (e.g. a second "Log in" button).
export function AuthTrigger({ mode = 'login', className, children, signedInLabel, guestOnly }: {
  mode?: AuthMode; className?: string; children: ReactNode; signedInLabel?: string; guestOnly?: boolean;
}) {
  const { open } = useAuthModal();
  return (
    <button type="button" className={`${className ?? ''}${guestOnly ? ' only-guest' : ''}`} onClick={() => open(mode)}>
      <span className="cta-g">{children}</span>
      {signedInLabel ? <span className="cta-m">{signedInLabel}</span> : null}
    </button>
  );
}

function Modal({ mode, setMode, onClose, returnFocus, onDone }: {
  mode: AuthMode; setMode: (m: AuthMode) => void; onClose: () => void;
  returnFocus: React.MutableRefObject<HTMLElement | null>; onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const register = mode === 'register';

  // Esc closes, Tab stays inside the dialog, page scroll is locked, focus returns to the button that opened it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const f = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])') ?? []);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('input')?.focus());
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const back = returnFocus.current;
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; back?.focus(); };
  }, [onClose, returnFocus]);

  const title = register ? 'Create your account' : 'Welcome back';
  return createPortal(
    <div className="am-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="am-modal" ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        <div className="am-head">
          <span className="am-ico"><Lock size={17} /></span>
          <b>{title}</b>
          <button type="button" className="am-close" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="am-body">
          <p className="am-intro">{register ? 'Sign up with your email to start analysing your papers.' : 'Sign in to your research workspace.'}</p>
          <Form key={mode} register={register} onDone={onDone} />
          <div className="am-switch">
            {register ? 'Already have an account? ' : 'New to EmpiricX? '}
            <button type="button" onClick={() => setMode(register ? 'login' : 'register')}>{register ? 'Sign in' : 'Create an account'}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Form({ register, onDone }: { register: boolean; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (register && password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      const res = await fetch(register ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: { email: string }; error?: string };
      if (!res.ok || !data.user) { setError(data.error ?? 'Something went wrong. Please try again.'); setBusy(false); return; }
      onDone(); // keep the button busy while /app loads
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {error && <div className="am-error" role="alert">{error}</div>}
      <label className="am-field"><span>Email</span>
        <input type="email" required autoComplete="username" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" />
      </label>
      <label className="am-field"><span>Password</span>
        <div className="am-pw">
          <input type={show ? 'text' : 'password'} required minLength={register ? 8 : undefined} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={register ? 'At least 8 characters' : 'Your password'} />
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
      </label>
      {register && (
        <label className="am-field"><span>Confirm password</span>
          <input type={show ? 'text' : 'password'} required maxLength={128} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat your password" />
        </label>
      )}
      <button className="am-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form>
  );
}
