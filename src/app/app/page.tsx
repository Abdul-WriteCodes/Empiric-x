'use client';
import { useAuth } from '@/components/AuthGate';
import BrandMark from '@/components/BrandMark';

export default function Workspace() {
  const { email, signOut } = useAuth();
  return (
    <>
      <header className="app-top">
        <a className="brand" href="/app"><BrandMark />EmpiricX</a>
        <div className="app-user">
          <span title={email}>{email}</span>
          <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="app-main">
        <h1>Your research workspace</h1>
        <p>Your account is ready. Uploading papers and building your comparison table arrives in the next release.</p>
        <div className="empty-card">No papers yet.</div>
      </main>
    </>
  );
}
