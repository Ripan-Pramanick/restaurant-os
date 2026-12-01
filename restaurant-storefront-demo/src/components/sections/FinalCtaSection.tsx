import { ArrowRight, Calendar } from 'lucide-react';

export function FinalCtaSection() {
  return (
    <section className="relative overflow-hidden bg-[#33251E] py-24 text-[#F8F5EF]">
      <img
        src="/images/plating-poster.svg"
        alt="Plated gourmet course"
        className="absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#33251E] via-[#33251E]/80 to-[#33251E]/65" />

      <div className="relative z-10 mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#C6A15B]">
          Join Us This Evening
        </p>
        <h2 className="mt-3 font-serif text-4xl font-bold text-white sm:text-5xl">
          Your Table Is Waiting.
        </h2>
        <p className="mt-3 text-base text-[#EFE8DB]/90">
          Make your next dining experience unforgettable.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <a
            href="#menu"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C6A15B] px-7 py-4 text-xs font-bold uppercase tracking-wider text-[#33251E] transition-colors hover:bg-[#D5B26E]"
          >
            <span>Explore Our Menu</span>
            <ArrowRight className="h-4 w-4" />
          </a>

          <a
            href="#reservation"
            className="inline-flex items-center gap-2 rounded-xl border border-[#C6A15B]/50 bg-[#33251E]/80 px-7 py-4 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-[#C6A15B]"
          >
            <Calendar className="h-4 w-4 text-[#C6A15B]" />
            <span>Reserve a Table</span>
          </a>
        </div>
      </div>
    </section>
  );
}