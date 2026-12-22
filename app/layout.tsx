import type { Metadata } from 'next';
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  Source_Serif_4,
  IBM_Plex_Mono,
} from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/AppContext';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-prose',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Rhetora — Read sharply. Write with purpose.',
  description:
    'Platform latihan bahasa Inggris akademik & IELTS Academic berbasis AI dengan energi fokus, umpan balik bukti teks, dan progres adaptif.',
  openGraph: {
    title: 'Rhetora — Read sharply. Write with purpose.',
    description:
      'Platform latihan bahasa Inggris akademik & IELTS Academic berbasis AI dengan energi fokus, umpan balik bukti teks, dan progres adaptif.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Rhetora — Read sharply. Write with purpose.',
    description:
      'Platform latihan bahasa Inggris akademik & IELTS Academic berbasis AI.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`dark ${bricolage.variable} ${jakarta.variable} ${sourceSerif.variable} ${ibmMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
