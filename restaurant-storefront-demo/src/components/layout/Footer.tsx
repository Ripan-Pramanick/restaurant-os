import { UtensilsCrossed } from 'lucide-react';
import type { MenuCategory } from '@/data/menu';
import { RESTAURANT_CONFIG } from '@/data/restaurant';

export function Footer({
  categories,
  onSelectCategory,
}: {
  categories: MenuCategory[];
  onSelectCategory: (category: MenuCategory) => void;
}) {
  return (
    <footer className="bg-[#33251E] text-[#EFE8DB]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <a href="#home" className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C6A15B]/40 bg-[#433128] text-[#C6A15B]">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div>
                <span className="block font-serif text-xl font-bold text-white">
                  {RESTAURANT_CONFIG.name}
                </span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
                  {RESTAURANT_CONFIG.subtitle}
                </span>
              </div>
            </a>
            <p className="text-xs leading-relaxed text-[#D8CCB9]">
              A standalone customer-facing hospitality storefront crafted with warm lighting,
              seasonal plates, and unhurried dining in mind.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C6A15B]">
              Explore
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs text-[#EFE8DB]/85">
              <li>
                <a href="#home" className="hover:text-white">
                  Home
                </a>
              </li>
              <li>
                <a href="#signature-story" className="hover:text-white">
                  Signature Dish Story
                </a>
              </li>
              <li>
                <a href="#menu" className="hover:text-white">
                  Menu
                </a>
              </li>
              <li>
                <a href="#our-story" className="hover:text-white">
                  Our Story
                </a>
              </li>
              <li>
                <a href="#gallery" className="hover:text-white">
                  Gallery
                </a>
              </li>
              <li>
                <a href="#reservation" className="hover:text-white">
                  Reservation
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C6A15B]">
              Menu Categories
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs text-[#EFE8DB]/85">
              {categories
                .filter((c) => c !== 'All')
                .map((cat) => (
                  <li key={cat}>
                    <a
                      href="#menu"
                      onClick={() => onSelectCategory(cat)}
                      className="hover:text-white"
                    >
                      {cat}
                    </a>
                  </li>
                ))}
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C6A15B]">
              Visit &amp; Contact (Demo)
            </h3>
            <div className="space-y-2 text-xs text-[#EFE8DB]/85">
              <p>{RESTAURANT_CONFIG.placeholders.address}</p>
              <p>{RESTAURANT_CONFIG.placeholders.phone}</p>
              <p>
                {RESTAURANT_CONFIG.placeholders.openingDays}:{' '}
                {RESTAURANT_CONFIG.placeholders.openingHours}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {RESTAURANT_CONFIG.socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  className="rounded-lg border border-[#C6A15B]/35 px-2.5 py-1 text-[11px] text-[#EFE8DB] hover:border-[#C6A15B] hover:text-white"
                >
                  {social.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-[#4B382E] pt-6 text-xs text-[#C7B9A5] sm:flex-row">
          <p>© 2026 {RESTAURANT_CONFIG.name}. Standalone Storefront.</p>
          <p>Live menu synced with Supabase.</p>
        </div>
      </div>
    </footer>
  );
}