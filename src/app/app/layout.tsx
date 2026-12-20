import type { Metadata } from 'next';
import AuthGate from '@/components/AuthGate';

// The signed-in app is private: keep it out of search results.
export const metadata: Metadata = {
  title: 'Workspace',
  robots: { index: false, follow: false },
};

// Everything under /app requires sign-in. The public landing page lives outside this layout.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
