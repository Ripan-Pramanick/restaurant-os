'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react';
import { DEMO_TESTIMONIALS } from '@/data/testimonials';

export function TestimonialsSection() {
  const [activeIdx, setActiveIdx] = React.useState(0);

  return (
    <section className="border-t border-[#E4D9C6] bg-white py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
            Guest Notes • Sample / Demo Testimonials
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
            Notes From the Dining Room
          </h2>
          <p className="mt-1.5 text-xs text-[#7A6655]">
            Illustrative demo guest notes shown for storefront preview purposes.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {DEMO_TESTIMONIALS.map((note, idx) => {
            const highlighted = idx === activeIdx;
            return (
              <div
                key={note.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-all ${
                  highlighted
                    ? 'border-[#C6A15B] bg-[#F8F5EF] shadow-sm'
                    : 'border-[#E4D9C6] bg-white'
                }`}
              >
                <div className="space-y-3">
                  <Quote className="h-5 w-5 text-[#C6A15B]" />
                  <p className="text-sm leading-relaxed text-[#4F3E33]">{note.quote}</p>
                </div>

                <div className="mt-6 border-t border-[#E4D9C6] pt-3">
                  <p className="font-serif text-sm font-bold text-[#33251E]">{note.guestLabel}</p>
                  <p className="text-[11px] text-[#7A6655]">
                    {note.occasionLabel} • {note.sampleRating}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() =>
              setActiveIdx((prev) => (prev - 1 + DEMO_TESTIMONIALS.length) % DEMO_TESTIMONIALS.length)
            }
            aria-label="Highlight previous sample note"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#F8F5EF] text-[#33251E] hover:border-[#C6A15B]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {DEMO_TESTIMONIALS.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`Select sample note ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                activeIdx === idx ? 'w-6 bg-[#33251E]' : 'w-2 bg-[#D6C7B2]'
              }`}
            />
          ))}

          <button
            type="button"
            onClick={() => setActiveIdx((prev) => (prev + 1) % DEMO_TESTIMONIALS.length)}
            aria-label="Highlight next sample note"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#F8F5EF] text-[#33251E] hover:border-[#C6A15B]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}