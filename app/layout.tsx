import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/AppContext';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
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
    'Platform pembelajaran bahasa Inggris akademik dan latihan IELTS Academic berbasis AI. Jalur belajar terstruktur, bank soal tervalidasi, dan umpan balik berbasis bukti.',
  openGraph: {
    title: 'Rhetora — Read sharply. Write with purpose.',
    description:
      'Platform pembelajaran bahasa Inggris akademik dan latihan IELTS Academic berbasis AI.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Rhetora — Read sharply. Write with purpose.',
    description:
      'Platform pembelajaran bahasa Inggris akademik dan latihan IELTS Academic berbasis AI.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`dark ${fraunces.variable} ${jakarta.variable} ${ibmMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
