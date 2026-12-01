'use client';

import * as React from 'react';
import { Menu, ShoppingBag, UtensilsCrossed, X } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Menu', href: '#menu' },
  { label: 'Our Story', href: '#our-story' },
  { label: 'Gallery', href: '#gallery' },
  { label: 'Reservation', href: '#reservation' },
  { label: 'Contact', href: '#contact' },
] as const;

export function Navbar({
  cartCount,
  onOpenCart,
}: {
  cartCount: number;
  onOpenCart: () => void;
}) {
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-500 ${
        scrolled
          ? 'px-3 pt-3 sm:px-6 sm:pt-4'
          : 'bg-gradient-to-b from-[#231710]/60 via-[#231710]/25 to-transparent px-4 py-4 sm:px-6 lg:px-8'
      }`}
    >
      <div
        className={`mx-auto flex items-center justify-between transition-all duration-500 ${
          scrolled
            ? 'max-w-6xl rounded-2xl border border-[#DFD2BC] bg-[#F8F5EF]/95 px-4 py-2.5 shadow-[0_18px_42px_-12px_rgba(51,37,30,0.22)] ring-1 ring-[#C6A15B]/25 backdrop-blur-md sm:rounded-full sm:px-6'
            : 'max-w-7xl'
        }`}
      >
        <a href="#home" className="group flex items-center gap-3">
          <span
            className={`flex items-center justify-center border transition-all duration-300 ${
              scrolled
                ? 'h-9 w-9 rounded-full border-[#DFD2BC] bg-white text-[#33251E] shadow-2xs'
                : 'h-10 w-10 rounded-xl border-white/25 bg-[#33251E]/80 text-[#C6A15B]'
            }`}
          >
            <UtensilsCrossed className={scrolled ? 'h-4 w-4' : 'h-5 w-5'} />
          </span>
          <div>
            <span
              className={`block font-serif font-bold leading-none tracking-tight transition-all duration-300 ${
                scrolled ? 'text-lg text-[#33251E]' : 'text-xl text-white drop-shadow-xs'
              }`}
            >
              {RESTAURANT_CONFIG.name}
            </span>
            <span
              className={`mt-1 block text-[9px] font-semibold uppercase tracking-[0.22em] transition-colors duration-300 ${
                scrolled ? 'text-[#8C682A]' : 'text-[#EFE8DB]/90'
              }`}
            >
              {RESTAURANT_CONFIG.subtitle}
            </span>
          </div>
        </a>

        <nav aria-label="Primary Navigation" className="hidden items-center gap-6 lg:gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`text-sm font-medium transition-colors duration-300 ${
                scrolled
                  ? 'text-[#4F3E33] hover:text-[#33251E]'
                  : 'text-white/95 drop-shadow-xs hover:text-[#C6A15B]'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open Demo Cart (${cartCount} items)`}
            className={`relative flex items-center justify-center border transition-all duration-300 ${
              scrolled
                ? 'h-9 w-9 rounded-full border-[#DFD2BC] bg-white text-[#33251E] hover:border-[#C6A15B]'
                : 'h-10 w-10 rounded-xl border-white/25 bg-[#33251E]/80 text-white hover:border-[#C6A15B]'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C6A15B] px-1 text-[10px] font-bold text-[#33251E]">
              {cartCount}
            </span>
          </button>

          <a
            href="#menu"
            className={`hidden bg-[#33251E] text-xs font-semibold tracking-wide text-[#F8F5EF] ring-1 ring-[#C6A15B]/45 transition-all hover:bg-[#46332A] sm:inline-flex ${
              scrolled ? 'rounded-full px-5 py-2' : 'rounded-xl px-5 py-2.5'
            }`}
          >
            Order Online
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle Mobile Menu"
            className={`flex items-center justify-center border transition-all md:hidden ${
              scrolled
                ? 'h-9 w-9 rounded-full border-[#DFD2BC] bg-white text-[#33251E]'
                : 'h-10 w-10 rounded-xl border-white/25 bg-[#33251E]/80 text-white'
            }`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={`mx-auto mt-2 max-w-6xl rounded-2xl border border-[#DFD2BC] bg-[#F8F5EF]/98 px-4 py-4 shadow-2xl backdrop-blur-md md:hidden ${
            scrolled ? '' : 'mx-0'
          }`}
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1.5">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#33251E] transition-colors hover:bg-[#EFE8DB]"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#menu"
              onClick={() => setMobileOpen(false)}
              className="mt-2 block rounded-xl bg-[#33251E] py-3 text-center text-xs font-semibold tracking-wider text-white"
            >
              Order Online
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}