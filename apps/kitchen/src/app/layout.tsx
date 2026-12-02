import type { Metadata } from 'next';
import { Inter, Manrope } from 'next/font/google';
import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
    icons: { icon: '/logo.webp', apple: '/logo.webp' },
  title: 'RESTAURANT OS — Kitchen Display System (KDS)',
  description: 'High-contrast station-routed Kitchen Display System PWA',
};

export default function KitchenRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-obsidian font-sans text-white antialiased">{children}</body>
    </html>
  );
}