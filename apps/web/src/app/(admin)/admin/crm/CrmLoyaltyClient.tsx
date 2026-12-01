'use client';

import * as React from 'react';
import { Award, Cake, Gift, Plus, Ticket, UserPlus } from 'lucide-react';
import type { UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { createCouponAction, createCustomerAction, createRewardAction } from './actions';

export function CrmLoyaltyClient({
  customers,
  rewards,
  coupons,
}: {
  customers: Array<{
    id: UUID;
    fullName: string;
    phone: string;
    birthDate: string | null;
    referralCode: string;
    totalOrdersCount: number;
    lifetimeSpendFormatted: string;
    segment: string;
    pointsBalance: number;
    tier: string;
  }>;
  rewards: Array<{
    id: UUID;
    name: string;
    pointsRequired: number;
    discountFormatted: string;
  }>;
  coupons: Array<{
    id: UUID;
    code: string;
    discountFormatted: string;
    minOrderFormatted: string;
    isBirthdayOnly: boolean;
  }>;
}) {
  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [birthDate, setBirthDate] = React.useState('');
  const [referredByCode, setReferredByCode] = React.useState('');

  const [rewardName, setRewardName] = React.useState('');
  const [pointsReq, setPointsReq] = React.useState('250');
  const [rewardDiscount, setRewardDiscount] = React.useState('200');

  const [couponCode, setCouponCode] = React.useState('');
  const [couponDiscount, setCouponDiscount] = React.useState('150');
  const [minOrder, setMinOrder] = React.useState('799');
  const [birthdayOnly, setBirthdayOnly] = React.useState(false);

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const currentMonth = new Date().toISOString().slice(5, 7);
  const birthdayGuests = customers.filter(
    (c) => c.birthDate && c.birthDate.slice(5, 7) === currentMonth
  );

  async function handleSaveCustomer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const bd = birthDate.trim();
    const ref = referredByCode.trim();
    const res = await createCustomerAction({
      fullName: fullName.trim(),
      phone: phone.trim(),
      ...(bd ? { birthDate: bd } : {}),
      ...(ref ? { referredByCode: ref } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to add guest');
      return;
    }
    setFullName('');
    setPhone('');
    setBirthDate('');
    setReferredByCode('');
  }

  async function handleCreateReward(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await createRewardAction({
      name: rewardName.trim(),
      pointsRequired: Number(pointsReq),
      discountRupees: Number(rewardDiscount),
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to create reward');
      return;
    }
    setRewardName('');
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await createCouponAction({
      code: couponCode.trim().toUpperCase(),
      discountRupees: Number(couponDiscount),
      minOrderRupees: Number(minOrder),
      isBirthdayOnly: birthdayOnly,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to create coupon');
      return;
    }
    setCouponCode('');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Guest Retention & Loyalty Ledger</StatusBadge>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            Customer CRM, Loyalty Tiers & Promotional Offers
          </h2>
        </div>

        {birthdayGuests.length > 0 && (
          <StatusBadge tone="emerald">
            <Cake className="h-3.5 w-3.5" />
            <span>{birthdayGuests.length} Birthday Guests This Month</span>
          </StatusBadge>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Enroll Guest */}
        <SurfaceCard surface="obsidian" className="space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Enroll Guest Profile</h3>
          </div>
          <form onSubmit={handleSaveCustomer} className="space-y-2.5 text-xs">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Guest Full Name"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile Number"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="text"
              value={referredByCode}
              onChange={(e) => setReferredByCode(e.target.value)}
              placeholder="Referral Code (Optional)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <Button type="submit" variant="gold" isLoading={busy} className="w-full">
              Save Guest & Open Loyalty Account
            </Button>
          </form>
        </SurfaceCard>

        {/* Loyalty Reward Tier Catalog */}
        <SurfaceCard surface="obsidian" className="space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Create Loyalty Reward</h3>
          </div>
          <form onSubmit={handleCreateReward} className="space-y-2.5 text-xs">
            <input
              type="text"
              required
              value={rewardName}
              onChange={(e) => setRewardName(e.target.value)}
              placeholder="Reward Title (e.g. ₹200 Signature Dessert Voucher)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                required
                value={pointsReq}
                onChange={(e) => setPointsReq(e.target.value)}
                placeholder="Points Required"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
              <input
                type="number"
                min="1"
                required
                value={rewardDiscount}
                onChange={(e) => setRewardDiscount(e.target.value)}
                placeholder="Discount (INR)"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
            </div>
            <Button type="submit" variant="outline" isLoading={busy} className="w-full">
              <Plus className="h-4 w-4 text-gold" />
              <span>Publish Reward</span>
            </Button>
          </form>
          <div className="divide-y divide-obsidian-border pt-2 text-xs">
            {rewards.map((r) => (
              <div key={r.id} className="flex justify-between py-2">
                <span className="text-white">{r.name}</span>
                <span className="font-semibold text-gold">
                  {r.pointsRequired} pts ({r.discountFormatted})
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>

        {/* Promo & Birthday Coupons */}
        <SurfaceCard surface="obsidian" className="space-y-3">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Create Promo / Birthday Coupon</h3>
          </div>
          <form onSubmit={handleCreateCoupon} className="space-y-2.5 text-xs">
            <input
              type="text"
              required
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Code (e.g. ROYAL150)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white uppercase"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                required
                value={couponDiscount}
                onChange={(e) => setCouponDiscount(e.target.value)}
                placeholder="Discount (INR)"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
              <input
                type="number"
                min="0"
                required
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                placeholder="Min Order (INR)"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-stone-light">
              <input
                type="checkbox"
                checked={birthdayOnly}
                onChange={(e) => setBirthdayOnly(e.target.checked)}
              />
              <span>Birthday Month Exclusive Offer</span>
            </label>
            <Button type="submit" variant="outline" isLoading={busy} className="w-full">
              <Plus className="h-4 w-4 text-gold" />
              <span>Activate Coupon</span>
            </Button>
          </form>
          <div className="divide-y divide-obsidian-border pt-2 text-xs">
            {coupons.map((cp) => (
              <div key={cp.id} className="flex justify-between py-2">
                <span className="font-mono font-bold text-gold">{cp.code}</span>
                <span className="text-stone-light">
                  {cp.discountFormatted} off (Min {cp.minOrderFormatted})
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Customer Segmentation & Loyalty Directory */}
      <SurfaceCard surface="obsidian" className="overflow-x-auto">
        <div className="mb-4 flex items-center gap-2">
          <Award className="h-4 w-4 text-gold" />
          <h3 className="font-display text-base font-semibold">
            Guest CRM Directory & Loyalty Balances ({customers.length})
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-obsidian-border text-stone">
            <tr>
              <th className="py-2.5">Guest</th>
              <th className="py-2.5">Phone</th>
              <th className="py-2.5">Segment</th>
              <th className="py-2.5">Tier</th>
              <th className="py-2.5">Points</th>
              <th className="py-2.5">Orders</th>
              <th className="py-2.5">Lifetime Spend</th>
              <th className="py-2.5">Referral Code</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-obsidian-border">
            {customers.map((c) => (
              <tr key={c.id}>
                <td className="py-3 font-semibold text-white">{c.fullName}</td>
                <td className="py-3 font-mono text-stone-light">{c.phone}</td>
                <td className="py-3">
                  <StatusBadge tone={c.segment === 'vip' ? 'gold' : 'stone'}>
                    {c.segment.toUpperCase()}
                  </StatusBadge>
                </td>
                <td className="py-3 uppercase text-gold">{c.tier}</td>
                <td className="py-3 font-mono font-bold text-white">{c.pointsBalance}</td>
                <td className="py-3">{c.totalOrdersCount}</td>
                <td className="py-3 font-semibold text-gold">{c.lifetimeSpendFormatted}</td>
                <td className="py-3 font-mono text-stone-light">{c.referralCode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SurfaceCard>
    </div>
  );
}