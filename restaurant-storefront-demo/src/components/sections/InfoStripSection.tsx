import { Clock, MapPin, Phone, Star } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';

export function InfoStripSection() {
  const { placeholders } = RESTAURANT_CONFIG;

  const items = [
    {
      icon: Star,
      label: placeholders.ratingLabel,
      detail: placeholders.ratingSublabel,
    },
    {
      icon: Clock,
      label: placeholders.openingHours,
      detail: placeholders.openingDays,
    },
    {
      icon: MapPin,
      label: 'Kolkata Flagship',
      detail: placeholders.address,
    },
    {
      icon: Phone,
      label: 'Reservations Desk',
      detail: placeholders.phone,
    },
  ];

  return (
    <section
      aria-label="Restaurant Information"
      className="border-y border-[#E4D9C6] bg-white py-6"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-[#EFE8DB] px-4 sm:grid-cols-2 sm:divide-y-0 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-[#EFE8DB] lg:px-8">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.detail}
              className={`flex items-start gap-3.5 py-3 sm:py-2 ${
                idx === 0 ? 'lg:pr-5' : idx === items.length - 1 ? 'lg:pl-5' : 'lg:px-5'
              }`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4D9C6] bg-[#F8F5EF] text-[#33251E]">
                <Icon className="h-4 w-4 text-[#C6A15B]" />
              </span>
              <div className="min-w-0">
                <p className="font-serif text-sm font-bold text-[#33251E]">{item.label}</p>
                <p className="mt-0.5 text-xs leading-snug text-[#6E5C4E]">{item.detail}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}