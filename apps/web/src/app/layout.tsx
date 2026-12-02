import './globals.css';
import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta' });

export const metadata: Metadata = {
    icons: { icon: '/logo.webp', apple: '/logo.webp' },
  title: 'RESTAURANT OS',
  description: 'Multi-Tenant Hospitality ERP, QR Ordering, POS & KDS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="min-h-screen bg-obsidian font-sans text-white antialiased">
        {children}
      </body>
    </html>
  );
}