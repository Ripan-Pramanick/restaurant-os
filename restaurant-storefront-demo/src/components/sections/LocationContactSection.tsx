import { Clock, Compass, ExternalLink, MapPin, Phone } from 'lucide-react';
import { RESTAURANT_CONFIG } from '@/data/restaurant';

export function LocationContactSection() {
  const { placeholders, socialLinks } = RESTAURANT_CONFIG;

  return (
    <section id="contact" className="border-t border-[#E4D9C6] bg-[#F8F5EF] py-20">
      <div id="location-contact" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
                Visit Us • Kolkata
              </p>
              <h2 className="mt-2 font-serif text-3xl font-bold text-[#33251E] sm:text-4xl">
                Location &amp; Contact
              </h2>
            </div>

            <div className="space-y-4 text-sm text-[#4F3E33]">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#C6A15B]" />
                <div>
                  <p className="font-semibold text-[#33251E]">Kolkata Flagship Address</p>
                  <p className="text-xs text-[#6E5C4E]">{placeholders.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#C6A15B]" />
                <div>
                  <p className="font-semibold text-[#33251E]">Opening Hours</p>
                  <p className="text-xs text-[#6E5C4E]">
                    {placeholders.openingDays}: {placeholders.openingHours}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#C6A15B]" />
                <div>
                  <p className="font-semibold text-[#33251E]">Reservations &amp; Enquiries</p>
                  <p className="text-xs text-[#6E5C4E]">{placeholders.phone}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={placeholders.directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#33251E] px-4 py-2.5 text-xs font-semibold text-[#F8F5EF] transition-colors hover:bg-[#49362C]"
              >
                <Compass className="h-4 w-4 text-[#C6A15B]" />
                <span>{placeholders.directionsLabel}</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#C6A15B]" />
              </a>

              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  className="rounded-xl border border-[#DFD2BC] bg-white px-3.5 py-2.5 text-xs font-medium text-[#5C4938] hover:border-[#C6A15B] hover:text-[#33251E]"
                >
                  {social.label}
                </a>
              ))}
            </div>
          </div>

          {/* Interactive Kolkata Map */}
          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[320px] overflow-hidden rounded-3xl border border-[#DFD2BC] bg-[#EFE8DB] shadow-sm">
              <iframe
                title="The Bistro Lounge — Kolkata Location Map"
                src={placeholders.mapEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="h-full min-h-[320px] w-full border-0"
              />

              <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DFD2BC] bg-[#F8F5EF]/95 px-4 py-2.5 shadow-md backdrop-blur-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#C6A15B]" />
                  <span className="text-xs font-semibold text-[#33251E]">
                    Park Street, Kolkata, West Bengal
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#6E5C4E]">
                  Open {placeholders.openingHours}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}