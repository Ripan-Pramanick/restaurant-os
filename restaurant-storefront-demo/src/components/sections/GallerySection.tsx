'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GALLERY_ITEMS, type GalleryItem } from '@/data/restaurant';

const GALLERY_CATEGORIES = ['All', 'Food', 'Interior', 'Chef', 'Dining'] as const;
type GalleryFilter = (typeof GALLERY_CATEGORIES)[number];

export function GallerySection() {
  const [filter, setFilter] = React.useState<GalleryFilter>('All');
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null);

  const filteredItems = React.useMemo(() => {
    if (filter === 'All') return GALLERY_ITEMS;
    return GALLERY_ITEMS.filter((item) => item.category === filter);
  }, [filter]);

  React.useEffect(() => {
    if (lightboxIndex === null) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredItems.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredItems.length]);

  const activeItem: GalleryItem | undefined =
    lightboxIndex !== null ? filteredItems[lightboxIndex] : undefined;

  return (
    <section id="gallery" className="bg-[#F8F5EF] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
            Visual Journal
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
            Gallery
          </h2>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
          {GALLERY_CATEGORIES.map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setFilter(cat);
                  setLightboxIndex(null);
                }}
                className={`rounded-full border px-5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#33251E] bg-[#33251E] text-white'
                    : 'border-[#DFD2BC] bg-white text-[#4F3E33] hover:border-[#C6A15B]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="group relative overflow-hidden rounded-2xl border border-[#E4D9C6] bg-white text-left shadow-xs transition-all hover:-translate-y-1 hover:border-[#C6A15B] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#EFE8DB]">
                <img
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-4">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-[#8C682A]">
                  {item.category}
                </span>
                <h3 className="mt-1 font-serif text-base font-bold text-[#33251E]">{item.title}</h3>
                <p className="mt-0.5 text-xs text-[#6E5C4E]">{item.caption}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {activeItem && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33251E]/85 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-3xl border border-[#C6A15B]/40 bg-[#F8F5EF] text-[#33251E] shadow-2xl">
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close Lightbox"
              className="absolute right-4 top-4 z-10 rounded-full bg-white/95 p-2 text-[#33251E] shadow"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="aspect-[16/10] bg-[#EFE8DB]">
              <img
                src={activeItem.image}
                alt={activeItem.title}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#8C682A]">
                  {activeItem.category} ({lightboxIndex + 1} / {filteredItems.length})
                </p>
                <h3 className="font-serif text-xl font-bold">{activeItem.title}</h3>
                <p className="text-xs text-[#5C4938]">{activeItem.caption}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + filteredItems.length) % filteredItems.length
                    )
                  }
                  aria-label="Previous image"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFD2BC] bg-white text-[#33251E] hover:border-[#C6A15B]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex((lightboxIndex + 1) % filteredItems.length)}
                  aria-label="Next image"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFD2BC] bg-white text-[#33251E] hover:border-[#C6A15B]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}