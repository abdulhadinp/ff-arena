import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ArenaProvider } from '@/components/ArenaProvider';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FF Arena — Nepal Free Fire Esports Tournament Platform',
  description:
    'Mobile-first Free Fire esports tournament platform for Nepal featuring NPR wallet payouts via eSewa, Khalti & Fonepay, saved squad rosters, 15-minute Room ID reveals, and anti-cheat moderation.',
  openGraph: {
    title: 'FF Arena — Nepal Free Fire Esports Tournament Platform',
    description:
      'Compete in verified Free Fire Battle Royale & Clash Squad tournaments in Nepal with instant NPR prize pools.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FF Arena — Nepal Free Fire Esports Tournament Platform',
    description:
      'Compete in verified Free Fire Battle Royale & Clash Squad tournaments in Nepal with instant NPR prize pools.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#090a0d',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${barlowCondensed.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#090a0d] text-zinc-100 antialiased selection:bg-orange-500/30 selection:text-orange-200"
      >
        <ErrorBoundary>
          <ArenaProvider>{children}</ArenaProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
