'use client';

import * as React from 'react';
import { Box, Film, Sparkles } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';
import { SignatureDishCanvas } from '@/components/three/SignatureDishCanvas';
import { ScrollScrubVideo } from '@/components/video/ScrollScrubVideo';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

const STORY_CHAPTERS = [
  {
    step: '01 / AROMATICS & GLAZE',
    title: 'Layered Depth in Every Reduction',
    body: 'Slow-simmered pan reductions and cold-pressed herb oils form the foundation of our signature plates.',
  },
  {
    step: '02 / OPEN-FLAME SEAR',
    title: 'Balanced Heat & Tender Texture',
    body: 'Each cut is rested and finished over controlled heat for a golden crust and delicate interior.',
  },
  {
    step: '03 / ARTISANAL PLATING',
    title: 'Composed on Warm Ivory Porcelain',
    body: 'Charred greens, blistered heirloom tomatoes, and fresh garden herbs complete the dish moments before service.',
  },
];

export function SignatureScrollStorySection() {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [progress, setProgress] = React.useState(0);
  const [stageMode, setStageMode] = React.useState<'video' | '3d'>('video');

  const activeIndex = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
  const activeChapter = STORY_CHAPTERS[activeIndex] ?? STORY_CHAPTERS[0]!;

  return (
    <section
      id="signature-story"
      ref={containerRef}
      className={
        reducedMotion
          ? 'relative bg-[#231710] py-20'
          : 'relative h-[260vh] bg-[#231710]'
      }
    >
      {/* Pinned Full-Viewport Scroll-Scrubbed Stage */}
      <div
        className={
          reducedMotion
            ? 'relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'
            : 'sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden'
        }
      >
        {/* Background Scroll-Scrubbed Video OR Interactive 3D Plate */}
        <div className={reducedMotion ? 'relative h-[420px] rounded-3xl overflow-hidden' : 'absolute inset-0 h-full w-full'}>
          {stageMode === 'video' ? (
            <ScrollScrubVideo
              src={RESTAURANT_CONFIG.videos.signatureDish.src}
              poster={RESTAURANT_CONFIG.videos.signatureDish.poster}
              alt="Signature dish scroll-scrubbed sequence"
              triggerRef={containerRef}
              onProgressChange={setProgress}
              hudLabel="Signature Dish"
              className="h-full w-full"
            />
          ) : (
            <div className="relative h-full w-full bg-gradient-to-b from-[#EFE8DB] to-[#DFD1B8]">
              <ScrollScrubVideo
                src={RESTAURANT_CONFIG.videos.signatureDish.src}
                poster={RESTAURANT_CONFIG.videos.signatureDish.poster}
                alt="Scroll progress sync"
                triggerRef={containerRef}
                onProgressChange={setProgress}
                showHud={false}
                className="pointer-events-none h-0 w-0 opacity-0"
              />
              <SignatureDishCanvas
                scrollProgress={progress}
                poster={RESTAURANT_CONFIG.videos.signatureDish.poster}
              />
            </div>
          )}

          {stageMode === 'video' && (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#231710]/90 via-[#231710]/25 to-[#231710]/70" />
          )}
        </div>

        {/* Top Header + Mode Switcher */}
        <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 pt-24 sm:px-6 lg:px-8">
          <div>
            <p
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] ${
                stageMode === 'video' ? 'text-[#C6A15B]' : 'text-[#8C682A]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C6A15B]" />
              Scroll-Driven Culinary Story
            </p>
            <h2
              className={`mt-1.5 font-serif text-3xl font-bold sm:text-4xl ${
                stageMode === 'video' ? 'text-white' : 'text-[#33251E]'
              }`}
            >
              Anatomy of a Signature Plate
            </h2>
          </div>

          <div className="inline-flex items-center rounded-full border border-[#C6A15B]/40 bg-[#231710]/85 p-1 text-xs backdrop-blur-md">
            <button
              type="button"
              onClick={() => setStageMode('video')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                stageMode === 'video'
                  ? 'bg-[#C6A15B] text-[#231710]'
                  : 'text-[#EFE8DB] hover:text-white'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Scroll Video</span>
            </button>
            <button
              type="button"
              onClick={() => setStageMode('3d')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                stageMode === '3d'
                  ? 'bg-[#C6A15B] text-[#231710]'
                  : 'text-[#EFE8DB] hover:text-white'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D Plate</span>
            </button>
          </div>
        </div>

        {/* Bottom Floating Story Chapter Card */}
        <div className="relative z-20 mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="max-w-lg rounded-3xl border border-[#C6A15B]/40 bg-[#231710]/85 p-6 text-[#F8F5EF] shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#C6A15B]">
                {activeChapter.step}
              </p>
              <div className="flex items-center gap-1.5">
                {STORY_CHAPTERS.map((c, idx) => (
                  <span
                    key={c.step}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIndex ? 'w-5 bg-[#C6A15B]' : 'w-1.5 bg-white/30'
                    }`}
                  />
                ))}
              </div>
            </div>

            <h3 className="mt-2 font-serif text-2xl font-bold text-white">
              {activeChapter.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#EFE8DB]/90 sm:text-sm">
              {activeChapter.body}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}