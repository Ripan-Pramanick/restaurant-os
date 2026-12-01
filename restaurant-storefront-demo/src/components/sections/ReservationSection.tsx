'use client';

import * as React from 'react';
import { Calendar, CheckCircle2, Info } from 'lucide-react';

interface ReservationErrors {
  name?: string;
  phone?: string;
  date?: string;
  guests?: string;
  time?: string;
}

export function ReservationSection() {
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [date, setDate] = React.useState('');
  const [guests, setGuests] = React.useState('2');
  const [time, setTime] = React.useState('19:30');
  const [errors, setErrors] = React.useState<ReservationErrors>({});
  const [submittedPreview, setSubmittedPreview] = React.useState(false);

  function validate(): ReservationErrors {
    const next: ReservationErrors = {};
    if (name.trim().length < 2) {
      next.name = 'Please enter a guest name (at least 2 characters).';
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      next.phone = 'Please enter a valid demo phone number (at least 7 digits).';
    }
    if (!date) {
      next.date = 'Please select a preferred date.';
    }
    const guestCount = Number(guests);
    if (!Number.isFinite(guestCount) || guestCount < 1 || guestCount > 20) {
      next.guests = 'Select between 1 and 20 guests.';
    }
    if (!time) {
      next.time = 'Please choose a preferred seating time.';
    }
    return next;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setSubmittedPreview(false);
      return;
    }
    setSubmittedPreview(true);
  }

  return (
    <section id="reservation" className="border-t border-[#E4D9C6] bg-[#EFE8DB]/65 py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#DFD2BC] bg-white p-6 shadow-sm sm:p-10">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFE8DB] pb-6">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C682A]">
                <Calendar className="h-3.5 w-3.5 text-[#C6A15B]" />
                Table Reservation Preview
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold text-[#33251E]">
                Reserve a Table
              </h2>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 py-1.5 text-[11px] font-medium text-[#5C4938]">
              <Info className="h-3.5 w-3.5 text-[#C6A15B]" />
              Frontend Preview Only
            </span>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="res-name"
                  className="block text-xs font-semibold text-[#33251E]"
                >
                  Guest Name
                </label>
                <input
                  id="res-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 text-sm text-[#33251E] focus:border-[#33251E] focus:outline-none"
                />
                {errors.name && (
                  <p className="mt-1 text-xs font-medium text-[#A63232]">{errors.name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="res-phone"
                  className="block text-xs font-semibold text-[#33251E]"
                >
                  Phone Number
                </label>
                <input
                  id="res-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+00 000 000 0000"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 text-sm text-[#33251E] focus:border-[#33251E] focus:outline-none"
                />
                {errors.phone && (
                  <p className="mt-1 text-xs font-medium text-[#A63232]">{errors.phone}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="res-date"
                  className="block text-xs font-semibold text-[#33251E]"
                >
                  Date
                </label>
                <input
                  id="res-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 text-sm text-[#33251E] focus:border-[#33251E] focus:outline-none"
                />
                {errors.date && (
                  <p className="mt-1 text-xs font-medium text-[#A63232]">{errors.date}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="res-guests"
                  className="block text-xs font-semibold text-[#33251E]"
                >
                  Number of Guests
                </label>
                <select
                  id="res-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 text-sm text-[#33251E] focus:border-[#33251E] focus:outline-none"
                >
                  {['1', '2', '3', '4', '5', '6', '8', '10'].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === '1' ? 'Guest' : 'Guests'}
                    </option>
                  ))}
                </select>
                {errors.guests && (
                  <p className="mt-1 text-xs font-medium text-[#A63232]">{errors.guests}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="res-time"
                  className="block text-xs font-semibold text-[#33251E]"
                >
                  Preferred Time
                </label>
                <select
                  id="res-time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#DFD2BC] bg-[#F8F5EF] px-3.5 text-sm text-[#33251E] focus:border-[#33251E] focus:outline-none"
                >
                  <option value="12:30">12:30 PM</option>
                  <option value="14:00">02:00 PM</option>
                  <option value="19:30">07:30 PM</option>
                  <option value="20:30">08:30 PM</option>
                  <option value="21:30">09:30 PM</option>
                </select>
                {errors.time && (
                  <p className="mt-1 text-xs font-medium text-[#A63232]">{errors.time}</p>
                )}
              </div>
            </div>

            {submittedPreview && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-2xl border border-[#C6A15B] bg-[#F8F5EF] p-4 text-xs text-[#33251E]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8C682A]" />
                <div>
                  <p className="font-bold">
                    Preview Request Logged for {name} ({guests} Guests on {date} at {time})
                  </p>
                  <p className="mt-1 text-[#5C4938]">
                    Note: This form is a frontend UI preview only. No real reservation has been
                    submitted or confirmed.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-xs text-[#7A6655]">
                Demo preview form — no backend booking is created.
              </p>
              <button
                type="submit"
                className="rounded-xl bg-[#33251E] px-7 py-3.5 text-xs font-semibold text-[#F8F5EF] transition-colors hover:bg-[#49362C]"
              >
                Request a Table
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}