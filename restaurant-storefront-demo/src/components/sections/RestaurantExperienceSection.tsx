'use client';

import * as React from 'react';
import { Sparkles } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';
import { ScrollScrubVideo } from '@/components/video/ScrollScrubVideo';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export function RestaurantExperienceSection() {
  const reducedMotion = usePrefersReducedMotion();
  const experienceRef = React.useRef<HTMLElement>(null);

  return (
    <section
      ref={experienceRef}
      className={
        reducedMotion
          ? 'border-y border-[#E4D9C6] bg-[#EFE8DB]/55 py-20'
          : 'relative h-[220vh] border-y border-[#E4D9C6] bg-[#EFE8DB]/55'
      }
    >
      <div
        className={
          reducedMotion
            ? 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'
            : 'sticky top-0 flex h-screen w-full items-center overflow-hidden'
        }
      >
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-[#DFD2BC] bg-[#33251E] shadow-xl lg:col-span-7">
            <ScrollScrubVideo
              src={RESTAURANT_CONFIG.videos.restaurantInterior.src}
              poster={RESTAURANT_CONFIG.videos.restaurantInterior.poster}
              alt="The Bistro Lounge room, tables, and warm pendant lighting"
              triggerRef={experienceRef}
              hudLabel="Dining Room"
              className="aspect-[16/10] w-full"
            />
          </div>

          <div className="space-y-5 lg:col-span-5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
              <Sparkles className="h-3.5 w-3.5 text-[#C6A15B]" />
              The Atmosphere
            </p>
            <h2 className="font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
              Soft Lighting, Warm Timber &amp; Quiet Comfort
            </h2>
            <p className="text-sm leading-relaxed text-[#5C4938]">
              Designed with warm ivory linen, rich espresso woodwork, and soft amber pendant
              lighting, our dining room invites guests to settle in and enjoy the rhythm of the
              evening.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-2xl border border-[#DFD2BC] bg-white p-4">
                <p className="font-serif text-base font-bold text-[#33251E]">Intimate Seating</p>
                <p className="mt-1 text-xs text-[#6E5C4E]">
                  Spaced tables suited for couples and family gatherings.
                </p>
              </div>
              <div className="rounded-2xl border border-[#DFD2BC] bg-white p-4">
                <p className="font-serif text-base font-bold text-[#33251E]">Evening Glow</p>
                <p className="mt-1 text-xs text-[#6E5C4E]">
                  Warm ambient acoustics and curated dining service.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}