'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Clock, Eye, Plus, Star, X } from 'lucide-react';
import type { MenuItem } from '@/data/menu';
import { formatDemoPrice } from '@/lib/format';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export function SignatureDishesSection({
  items,
  onAddToCart,
}: {
  items: MenuItem[];
  onAddToCart: (item: MenuItem) => void;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [selectedDish, setSelectedDish] = React.useState<MenuItem | null>(null);

  const signatureItems = React.useMemo(() => {
    const featured = items.filter((item) => item.isSignature);
    return (featured.length > 0 ? featured : items).slice(0, 4);
  }, [items]);

  React.useEffect(() => {
    if (!selectedDish) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDish(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDish]);

  return (
    <section className="border-t border-[#E4D9C6] bg-[#F8F5EF] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
            Our Specials
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
            Our Signature Dishes
          </h2>
          <p className="mt-2 text-sm text-[#6E5C4E]">
            Handpicked house favourites curated fresh from our kitchen.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {signatureItems.map((dish, index) => (
            <motion.article
              key={dish.id}
              initial={reducedMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: index * 0.08 }}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E4D9C6] bg-white p-3.5 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-[#C6A15B] hover:shadow-lg"
            >
              <div>
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#EFE8DB]">
                  <img
                    src={dish.image}
                    alt={dish.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/images/dishes/grilled-steak.svg';
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-white/92 px-2.5 py-0.5 text-[10px] font-semibold text-[#33251E]">
                    {dish.dietary}
                  </span>
                </div>

                <div className="mt-4 flex items-start justify-between gap-2 px-1">
                  <h3 className="font-serif text-lg font-bold leading-snug text-[#33251E]">
                    {dish.name}
                  </h3>
                  <span className="shrink-0 font-serif text-base font-bold text-[#33251E]">
                    {formatDemoPrice(dish.demoPrice)}
                  </span>
                </div>

                <p className="mt-1.5 line-clamp-2 px-1 text-xs leading-relaxed text-[#6E5C4E]">
                  {dish.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#EFE8DB] px-1 pt-3">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E5C4E]">
                  <Star className="h-3.5 w-3.5 fill-[#C6A15B] text-[#C6A15B]" />
                  <span>{dish.sampleRating}</span>
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedDish(dish)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFE8DB] px-3 py-1.5 text-xs font-semibold text-[#33251E] transition-colors hover:bg-[#33251E] hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>View Dish</span>
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      </div>

      {selectedDish && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedDish.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33251E]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#E4D9C6] bg-[#F8F5EF] text-[#33251E] shadow-2xl">
            <div className="relative h-60 bg-[#EFE8DB]">
              <img
                src={selectedDish.image}
                alt={selectedDish.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = '/images/dishes/grilled-steak.svg';
                }}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedDish(null)}
                aria-label="Close dish preview"
                className="absolute right-3.5 top-3.5 rounded-full bg-white/95 p-2 text-[#33251E] shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8C682A]">
                    {selectedDish.category} • {selectedDish.dietary}
                  </span>
                  <h3 className="mt-1 font-serif text-2xl font-bold">{selectedDish.name}</h3>
                </div>
                <span className="font-serif text-xl font-bold">
                  {formatDemoPrice(selectedDish.demoPrice)}
                </span>
              </div>

              <p className="text-sm leading-relaxed text-[#5C4938]">{selectedDish.description}</p>

              {selectedDish.keyElements && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A6655]">
                    Key Culinary Elements
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedDish.keyElements.map((el) => (
                      <span
                        key={el}
                        className="rounded-full border border-[#DFD2BC] bg-white px-3 py-1 text-xs font-medium text-[#33251E]"
                      >
                        {el}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E4D9C6] pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#6E5C4E]">
                  <Clock className="h-4 w-4 text-[#C6A15B]" />
                  Approx. {selectedDish.prepMinutes} mins • {selectedDish.sampleRating}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(selectedDish);
                    setSelectedDish(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#33251E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#49362C]"
                >
                  <Plus className="h-4 w-4 text-[#C6A15B]" />
                  <span>Add to Demo Tray</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}