'use client';

import * as React from 'react';
import { ArrowRight, Calendar, ChefHat, Leaf, Utensils } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';
import { ScrollScrubVideo } from '@/components/video/ScrollScrubVideo';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

const HERO_STORY_STAGES = [
  {
    eyebrow: '01 / ARRIVAL & AMBIANCE',
    title: 'Warm Golden Light',
    body: 'Scroll slowly to glide through our candlelit dining room frame by frame.',
  },
  {
    eyebrow: '02 / ARTISANAL SERVICE',
    title: 'Unhurried Hospitality',
    body: 'Every table is set with crisp ivory linen and attentive seasonal care.',
  },
  {
    eyebrow: '03 / CULINARY CRAFT',
    title: 'Fresh From the Pass',
    body: 'Continue scrolling to explore our signature plates and full menu.',
  },
] as const;

export function HeroSection() {
  const reducedMotion = usePrefersReducedMotion();
  const heroTriggerRef = React.useRef<HTMLElement>(null);
  const [progress, setProgress] = React.useState(0);

  const stageIndex = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
  const activeStage = HERO_STORY_STAGES[stageIndex] ?? HERO_STORY_STAGES[0];

  return (
    <section
      id="home"
      ref={heroTriggerRef}
      className={
        reducedMotion
          ? 'relative min-h-screen overflow-x-clip bg-[#33251E] pt-20'
          : 'relative h-[220vh] bg-[#33251E] sm:h-[250vh] lg:h-[270vh]'
      }
    >
      {/* Pinned Full-Viewport Hero Stage */}
      <div
        className={
          reducedMotion
            ? 'relative flex min-h-screen items-center overflow-hidden'
            : 'sticky top-0 flex h-screen w-full items-center overflow-hidden pt-16'
        }
      >
        {/* Scroll-Controlled Hero Video (Progress 0 -> 1 mapped to 0 -> video.duration) */}
        <ScrollScrubVideo
          src={RESTAURANT_CONFIG.videos.hero.src}
          poster={RESTAURANT_CONFIG.videos.hero.poster}
          alt="The Bistro Lounge dining room and signature plated dish"
          triggerRef={heroTriggerRef}
          onProgressChange={setProgress}
          className="absolute inset-0 h-full w-full"
        />

        {/* Balanced Translucent Warm-Ivory Left Scrim — Keeps Video Naturally Visible Behind Text */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#F8F5EF]/84 via-[#F8F5EF]/62 to-[#231710]/30 md:bg-gradient-to-r md:from-[#F8F5EF]/84 md:via-[#F8F5EF]/52 md:to-transparent lg:w-[66%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#231710]/55 to-transparent"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 md:grid-cols-12 lg:px-8">
          {/* Left Editorial Typography & CTAs */}
          <div className="space-y-5 md:col-span-7 lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#DFD2BC]/90 bg-[#F8F5EF]/90 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#33251E] shadow-2xs backdrop-blur-xs">
              {RESTAURANT_CONFIG.hero.eyebrow}
            </p>

            <h1 className="font-serif text-4xl font-bold leading-[1.06] tracking-tight text-[#2A1D16] [text-shadow:0_1px_18px_rgba(248,245,239,0.75)] sm:text-5xl lg:text-[62px]">
              {RESTAURANT_CONFIG.hero.heading}
            </h1>

            <p className="max-w-lg text-sm font-medium leading-relaxed text-[#33251E] [text-shadow:0_1px_12px_rgba(248,245,239,0.7)] sm:text-base lg:text-lg">
              {RESTAURANT_CONFIG.hero.description}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <a
                href="#menu"
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-[#33251E] px-6 py-3.5 text-xs font-semibold tracking-wide text-[#F8F5EF] shadow-md transition-all hover:bg-[#49362C] sm:px-7 sm:text-sm"
              >
                <span>{RESTAURANT_CONFIG.hero.primaryCta}</span>
                <ArrowRight className="h-4 w-4 text-[#C6A15B]" />
              </a>

              <a
                href="#reservation"
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl border border-[#CBBBA0] bg-[#F8F5EF]/95 px-6 py-3.5 text-xs font-semibold tracking-wide text-[#33251E] shadow-2xs backdrop-blur-xs transition-colors hover:border-[#33251E] hover:bg-white sm:px-7 sm:text-sm"
              >
                <Calendar className="h-4 w-4 text-[#C6A15B]" />
                <span>{RESTAURANT_CONFIG.hero.secondaryCta}</span>
              </a>
            </div>

            {/* Three Refined Hospitality Pillars */}
            <div className="grid max-w-md grid-cols-3 gap-3 pt-2 sm:gap-4">
              <div className="flex items-center gap-2 rounded-xl border border-[#DFD2BC]/75 bg-[#F8F5EF]/80 px-2.5 py-2 backdrop-blur-xs">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#33251E]">
                  <Utensils className="h-3.5 w-3.5 text-[#C6A15B]" />
                </span>
                <span className="text-[11px] font-semibold leading-tight text-[#33251E]">
                  Freshly
                  <br />
                  Prepared
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#DFD2BC]/75 bg-[#F8F5EF]/80 px-2.5 py-2 backdrop-blur-xs">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#33251E]">
                  <ChefHat className="h-3.5 w-3.5 text-[#C6A15B]" />
                </span>
                <span className="text-[11px] font-semibold leading-tight text-[#33251E]">
                  Artisanal
                  <br />
                  Kitchen
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#DFD2BC]/75 bg-[#F8F5EF]/80 px-2.5 py-2 backdrop-blur-xs">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#33251E]">
                  <Leaf className="h-3.5 w-3.5 text-[#C6A15B]" />
                </span>
                <span className="text-[11px] font-semibold leading-tight text-[#33251E]">
                  Selected
                  <br />
                  Ingredients
                </span>
              </div>
            </div>
          </div>

          {/* Right Compact Floating Story Card Synchronized with Scroll Progress */}
          <div className="flex justify-start md:col-span-5 md:justify-end lg:col-span-6">
            <div className="w-full max-w-[272px] rounded-2xl border border-[#C6A15B]/45 bg-[#33251E]/90 p-4 text-[#F8F5EF] shadow-[0_18px_40px_-12px_rgba(35,23,16,0.5)] backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#C6A15B]">
                  {activeStage.eyebrow}
                </p>
                <span className="text-[10px] font-semibold tabular-nums text-[#EFE8DB]/80">
                  {Math.round(progress * 100)}%
                </span>
              </div>

              <p className="mt-1.5 font-serif text-lg font-bold leading-snug text-white">
                {activeStage.title}
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-[#EFE8DB]/85">
                {activeStage.body}
              </p>

              {/* Champagne-Gold Synchronized Progress Bar */}
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  style={{ transform: `scaleX(${progress.toFixed(4)})` }}
                  className="h-full w-full origin-left bg-[#C6A15B] transition-transform duration-75"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}