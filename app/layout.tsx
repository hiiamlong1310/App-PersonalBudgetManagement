import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-ext-600.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-ext-700.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import './globals.css';
import { AppProvider } from '@/lib/storage/store';
import { AuthGate } from '@/components/AuthGate';
import { Shell } from '@/components/Shell';
import { RegisterSW } from '@/components/RegisterSW';
import { PrefsRoot } from '@/components/PrefsRoot';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '/App-PersonalBudgetManagement';

export const metadata: Metadata = {
  title: 'Sổ tài chính',
  description: 'Sổ thu chi cá nhân theo kỳ lương 25 → 24',
  robots: { index: false, follow: false },
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icon-192.png`, apple: `${base}/icon-192.png` },
  appleWebApp: { capable: true, title: 'Sổ tài chính', statusBarStyle: 'default' },
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f1f5f6', colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // prefs-init.js đổi data-theme/lang trước khi React chạy → bỏ cảnh báo lệch thuộc tính của <html>
    <html lang="vi" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="robots" content="noindex, nofollow" />
        {/* Script cùng nguồn (không phải bên thứ ba): áp dụng theme/ngôn ngữ đã lưu trước khi vẽ */}
        <script src={`${base}/prefs-init.js`} />
      </head>
      <body>
        <div className="aurora" aria-hidden="true"><i /><i /><i /><i /></div>
        <AppProvider>
          <PrefsRoot>
            <AuthGate><Shell>{children}</Shell></AuthGate>
          </PrefsRoot>
        </AppProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
