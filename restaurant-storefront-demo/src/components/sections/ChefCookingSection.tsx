'use client';

import * as React from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';
import { ScrollScrubVideo } from '@/components/video/ScrollScrubVideo';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export function ChefCookingSection() {
  const reducedMotion = usePrefersReducedMotion();
  const sectionRef = React.useRef<HTMLElement>(null);

  return (
    <section
      ref={sectionRef}
      className={
        reducedMotion
          ? 'relative overflow-hidden bg-[#33251E] py-20 text-[#F8F5EF]'
          : 'relative h-[220vh] bg-[#33251E] text-[#F8F5EF]'
      }
    >
      <div
        className={
          reducedMotion
            ? 'relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'
            : 'sticky top-0 flex h-screen w-full items-center overflow-hidden'
        }
      >
        {/* Single Full-Bleed Scroll-Controlled Chef Cooking Video (Eliminates dual-video GPU stutter) */}
        <ScrollScrubVideo
          src={RESTAURANT_CONFIG.videos.chefCooking.src}
          poster={RESTAURANT_CONFIG.videos.chefCooking.poster}
          alt="Chef finishing a dish in warm kitchen lighting"
          triggerRef={sectionRef}
          hudLabel="Chef Preparation"
          className="absolute inset-0 h-full w-full"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#33251E]/92 via-[#33251E]/75 to-[#33251E]/40" />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-5 lg:col-span-6">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
              <Flame className="h-4 w-4" />
              From Our Kitchen
            </p>

            <h2 className="font-serif text-3xl font-bold leading-tight text-white sm:text-5xl">
              Crafted With Passion. Served With Love.
            </h2>

            <p className="text-sm leading-relaxed text-[#EFE8DB]/90 sm:text-base">
              Every plate begins with careful preparation—whole spices toasted to order, stocks
              simmered slowly, and delicate garnishes placed moments before reaching your table.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#C6A15B]/35 bg-[#231710]/90 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-[#E5D5B7]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#C6A15B]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Precision Plating Craft
                </span>
                <span>Artisanal Pass</span>
              </div>
              <img
                src={RESTAURANT_CONFIG.videos.foodPlating.poster}
                alt="Precision food plating craft"
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}