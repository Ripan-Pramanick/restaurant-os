import type { Metadata } from 'next';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const serifFont = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
    icons: { icon: '/logo.webp', apple: '/logo.webp' },
  title: 'The Bistro Lounge — Restaurant & Cafe Storefront Demo',
  description:
    'A warm, editorial restaurant storefront homepage featuring seasonal cuisine, signature dishes, and table reservation preview.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${serifFont.variable} ${sansFont.variable}`}>
      <body className="min-h-screen bg-[#F8F5EF] font-sans text-[#33251E] antialiased">
        {children}
      </body>
    </html>
  );
}