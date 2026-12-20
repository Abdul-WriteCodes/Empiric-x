import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SITE } from '@/lib/site';
import { SESSION_HINT_SCRIPT } from '@/lib/sessionHint';

// metadataBase lets Next turn every relative URL into an absolute https://empiricx.8p8.dev/... URL.
export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: '%s | EmpiricX' },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: 'website', siteName: SITE.name, title: SITE.title, description: SITE.description },
  twitter: { card: 'summary', title: SITE.title, description: SITE.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: SITE.themeColor };

// AuthGate lives in /app/layout.tsx so the landing page can be public.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the hint script below sets data-session on <html> before React starts.
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SESSION_HINT_SCRIPT }} /></head>
      <body>{children}</body>
    </html>
  );
}
