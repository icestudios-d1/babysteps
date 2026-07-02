import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#f97316',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'BabySteps',
  description: "Track your baby's vitals, feeds and diapers.",
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BabySteps',
  },
  formatDetection: { telephone: false },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // First-load detection: zero users → setup wizard (path comes from middleware)
  const headersList = await headers();
  const pathname = headersList.get('x-pathname') ?? '/';
  // /login is deliberately NOT bypassed: unauthenticated first-run visits get
  // bounced to /login by the middleware, and this check forwards them to /setup.
  const isSetupBypass =
    pathname.startsWith('/setup') || pathname.startsWith('/api');

  if (!isSetupBypass) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);
    if (count === 0) redirect('/setup');
  }

  return (
    <html lang="en">
      <body className="min-h-screen bg-orange-50 text-stone-800 antialiased">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js')}",
          }}
        />
      </body>
    </html>
  );
}
