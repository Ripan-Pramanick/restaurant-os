'use client';

import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export function RestaurantStorySection() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section id="our-story" className="bg-[#F8F5EF] py-20">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.65 }}
          className="space-y-5 lg:col-span-5"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
            Our Story
          </p>
          <h2 className="font-serif text-3xl font-bold leading-tight text-[#33251E] sm:text-4xl">
            More Than Just a Dining Experience.
          </h2>
          <p className="text-sm leading-relaxed text-[#5C4938] sm:text-base">
            At The Bistro Lounge, hospitality is built around warmth, unhurried conversation, and
            honest cooking. Our kitchen focuses on carefully selected ingredients, balanced
            seasoning, and attentive craft in every course.
          </p>
          <p className="text-sm leading-relaxed text-[#6E5C4E]">
            Whether you join us for an intimate evening meal or a relaxed afternoon gathering, our
            dining room is designed to feel welcoming from the very first welcome.
          </p>
        </motion.div>

        <div className="grid grid-cols-12 items-center gap-4 lg:col-span-7">
          <div className="col-span-7 overflow-hidden rounded-3xl border border-[#E4D9C6] bg-white shadow-md">
            <img
              src="/images/gallery-interior.svg"
              alt="Warmly lit dining room tables and cream seating"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="col-span-5 space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#E4D9C6] bg-white shadow-sm">
              <img
                src="/images/gallery-chef.svg"
                alt="Chef plating a seasonal dish"
                className="aspect-square w-full object-cover"
              />
            </div>
            <div className="rounded-2xl border border-[#DFD2BC] bg-[#EFE8DB] p-4">
              <p className="font-serif text-base font-bold text-[#33251E]">
                Unhurried Hospitality
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5C4938]">
                Warm lighting, thoughtful table service, and freshly cooked plates.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}