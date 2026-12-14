import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/roboto-condensed/latin-400.css';
import '@fontsource/roboto-condensed/latin-ext-400.css';
import '@fontsource/roboto-condensed/vietnamese-400.css';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/latin-ext-700.css';
import '@fontsource/roboto-condensed/vietnamese-700.css';
import './globals.css';
import { AppProvider } from '@/lib/storage/store';
import { AuthGate } from '@/components/AuthGate';
import { Shell } from '@/components/Shell';
import { RegisterSW } from '@/components/RegisterSW';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '/App-PersonalBudgetManagement';

export const metadata: Metadata = {
  title: 'Sổ tài chính',
  description: 'Sổ thu chi cá nhân theo kỳ lương 25 → 24',
  robots: { index: false, follow: false },
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icon-192.png`, apple: `${base}/icon-192.png` },
  appleWebApp: { capable: true, title: 'Sổ tài chính', statusBarStyle: 'default' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#404040' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <head><meta name="robots" content="noindex, nofollow" /></head>
      <body>
        <AppProvider>
          <AuthGate><Shell>{children}</Shell></AuthGate>
        </AppProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
