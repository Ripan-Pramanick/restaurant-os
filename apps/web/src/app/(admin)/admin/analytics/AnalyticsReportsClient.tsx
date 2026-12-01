'use client';

import * as React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Receipt, TrendingUp } from 'lucide-react';
import type { BranchProfitAndLossSummary } from '@restaurant-os/business-logic';
import { formatINR, type Paise } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { recordExpenseAction } from './actions';

export function AnalyticsReportsClient({
  pnl,
  dailySeries,
  channelBreakdown,
  expenses,
}: {
  pnl: BranchProfitAndLossSummary;
  dailySeries: Array<{ date: string; netSalesRupees: number; orders: number }>;
  channelBreakdown: Array<{ channel: string; revenuePaise: Paise }>;
  expenses: Array<{
    id: string;
    category: string;
    title: string;
    vendorName: string | null;
    amountPaise: Paise;
    expenseDate: string;
  }>;
}) {
  const [category, setCategory] = React.useState<
    'ingredients' | 'utilities' | 'rent' | 'maintenance' | 'marketing' | 'packaging' | 'payroll' | 'other'
  >('ingredients');
  const [title, setTitle] = React.useState('');
  const [vendorName, setVendorName] = React.useState('');
  const [amountRupees, setAmountRupees] = React.useState('');
  const [expenseDate, setExpenseDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const vendor = vendorName.trim();
    const res = await recordExpenseAction({
      category,
      title: title.trim(),
      ...(vendor ? { vendorName: vendor } : {}),
      amountRupees: Number(amountRupees),
      expenseDate,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to record expense');
      return;
    }
    setTitle('');
    setVendorName('');
    setAmountRupees('');
  }

  return (
    <div className="space-y-8">
      <div>
        <StatusBadge tone="gold">Executive Financial & Sales Intelligence</StatusBadge>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
          Sales Analytics, Expenses & Profit/Loss Ledger
        </h2>
      </div>

      {/* P&L KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SurfaceCard surface="obsidian" className="space-y-1">
          <p className="text-xs uppercase text-stone">Net Revenue (Ex-Tax)</p>
          <p className="font-display text-2xl font-bold text-white">
            {formatINR(pnl.netRevenueExTaxPaise)}
          </p>
          <p className="text-[11px] text-stone-light">
            GST Collected: {formatINR(pnl.taxesCollectedPaise)}
          </p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1">
          <p className="text-xs uppercase text-stone">Operating Expenses</p>
          <p className="font-display text-2xl font-bold text-[#E8A54B]">
            {formatINR(pnl.operatingExpensesPaise)}
          </p>
          <p className="text-[11px] text-stone-light">Recorded branch overheads</p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1">
          <p className="text-xs uppercase text-stone">Net Operating Profit</p>
          <p className="font-display text-2xl font-bold text-gold">
            {formatINR(pnl.estimatedNetProfitPaise)}
          </p>
          <p className="text-[11px] text-[#49B684]">Margin: {pnl.netMarginPercent}%</p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1">
          <p className="text-xs uppercase text-stone">Discounts & Refunds</p>
          <p className="font-display text-2xl font-bold text-stone-light">
            {formatINR(pnl.discountsPaise)}
          </p>
          <p className="text-[11px] text-stone-light">
            Refunds: {formatINR(pnl.refundsPaise)}
          </p>
        </SurfaceCard>
      </div>

      {/* Recharts Revenue Growth Curve + Channel Revenue Split */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SurfaceCard surface="obsidian" className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-gold" />
              <h3 className="font-display text-base font-semibold">
                Daily Revenue Trajectory (INR)
              </h3>
            </div>
            <StatusBadge tone="gold">Last 14 Days</StatusBadge>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <defs>
                  <linearGradient id="goldRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6A15B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#C6A15B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#2E2B27" />
                <XAxis dataKey="date" stroke="#77736C" fontSize={11} />
                <YAxis stroke="#77736C" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1A1918',
                    borderColor: '#2E2B27',
                    borderRadius: '12px',
                    color: '#FFFFFF',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="netSalesRupees"
                  stroke="#C6A15B"
                  strokeWidth={2}
                  fill="url(#goldRevenueFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-4">
          <h3 className="font-display text-base font-semibold text-gold">
            Orders by Channel
          </h3>
          <div className="space-y-3 text-xs">
            {channelBreakdown.map((ch) => (
              <div
                key={ch.channel}
                className="flex items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-3"
              >
                <span className="font-semibold uppercase text-white">
                  {ch.channel.replace(/_/g, ' ')}
                </span>
                <span className="font-display font-bold text-gold">
                  {formatINR(ch.revenuePaise)}
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Operating Expense Logger & Ledger */}
      <SurfaceCard surface="obsidian" className="space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-gold" />
          <h3 className="font-display text-base font-semibold">Record Operating Expense</h3>
        </div>

        <form onSubmit={handleAddExpense} className="grid gap-3 text-xs sm:grid-cols-5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          >
            <option value="ingredients">Ingredients / Market</option>
            <option value="utilities">Gas / Electricity / Water</option>
            <option value="rent">Outlet Rent</option>
            <option value="packaging">Packaging Supplies</option>
            <option value="maintenance">Kitchen Maintenance</option>
            <option value="marketing">Marketing & Ads</option>
            <option value="payroll">Staff Payouts</option>
            <option value="other">Other Expense</option>
          </select>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense Title"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <input
            type="number"
            step="0.01"
            min="1"
            required
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            placeholder="Amount (INR)"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <Button type="submit" variant="gold" isLoading={busy}>
            <Plus className="h-4 w-4" />
            <span>Log Expense</span>
          </Button>
        </form>

        {errorMsg && <p className="text-xs text-[#E86B6B]">{errorMsg}</p>}

        <div className="divide-y divide-obsidian-border border-t border-obsidian-border pt-2 text-xs">
          {expenses.map((exp) => (
            <div key={exp.id} className="flex items-center justify-between py-2.5">
              <div>
                <span className="font-semibold text-white">{exp.title}</span>
                <span className="ml-2 uppercase text-stone">
                  [{exp.category}] • {exp.expenseDate}
                </span>
              </div>
              <span className="font-semibold text-[#E8A54B]">{formatINR(exp.amountPaise)}</span>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}