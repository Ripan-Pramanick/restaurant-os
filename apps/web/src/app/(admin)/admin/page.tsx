import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  ChefHat,
  Grid2x2,
  IndianRupee,
  MonitorSmartphone,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { formatINR, toPaise } from '@restaurant-os/types';
import { StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export default async function AdminDashboardPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  const [
    { data: orders },
    { data: tables },
    { data: lowStockItems },
    { data: activeTickets },
  ] = await Promise.all([
    supabase
      .from('orders')
      .select('id, order_number, channel, status, total_paise, placed_at')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .neq('status', 'cancelled')
      .order('placed_at', { ascending: false })
      .limit(25),
    supabase
      .from('restaurant_tables')
      .select('id, status')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('is_active', true),
    supabase
      .from('inventory_stock_balances')
      .select('id, name, current_base_qty, base_unit')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('is_low_stock', true),
    supabase
      .from('kitchen_tickets')
      .select('id, station_type, status')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .in('status', ['placed', 'accepted', 'preparing']),
  ]);

  const totalRevenuePaise = (orders ?? []).reduce(
    (sum, o) => sum + Number(o.total_paise ?? 0),
    0
  );
  const occupiedTables = (tables ?? []).filter((t) => t.status !== 'available').length;
  const totalTables = (tables ?? []).length;

  const posUrl = process.env.NEXT_PUBLIC_POS_APP_URL ?? 'http://localhost:3001';
  const kdsUrl = process.env.NEXT_PUBLIC_KITCHEN_APP_URL ?? 'http://localhost:3002';

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Live Multi-Channel Command Center</StatusBadge>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {ctx.tenantName} • Executive Overview
          </h1>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SurfaceCard surface="obsidian" className="space-y-1.5">
          <div className="flex items-center justify-between text-stone">
            <span className="text-xs uppercase">Recent Gross Sales</span>
            <IndianRupee className="h-4 w-4 text-gold" />
          </div>
          <p className="font-display text-2xl font-bold text-gold">
            {formatINR(toPaise(totalRevenuePaise))}
          </p>
          <p className="text-[11px] text-stone-light">{(orders ?? []).length} active/recent orders</p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1.5">
          <div className="flex items-center justify-between text-stone">
            <span className="text-xs uppercase">Floor Occupancy</span>
            <Grid2x2 className="h-4 w-4 text-gold" />
          </div>
          <p className="font-display text-2xl font-bold text-white">
            {occupiedTables} / {totalTables}
          </p>
          <p className="text-[11px] text-stone-light">Tables currently occupied</p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1.5">
          <div className="flex items-center justify-between text-stone">
            <span className="text-xs uppercase">Kitchen Queue</span>
            <ShoppingBag className="h-4 w-4 text-gold" />
          </div>
          <p className="font-display text-2xl font-bold text-white">
            {(activeTickets ?? []).length}
          </p>
          <p className="text-[11px] text-stone-light">Live station tickets in prep</p>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-1.5">
          <div className="flex items-center justify-between text-stone">
            <span className="text-xs uppercase">Inventory Alerts</span>
            <AlertTriangle className="h-4 w-4 text-[#E86B6B]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#E86B6B]">
            {(lowStockItems ?? []).length}
          </p>
          <p className="text-[11px] text-stone-light">SKUs below reorder threshold</p>
        </SurfaceCard>
      </div>

      {/* Quick Launch Operations */}
      <div className="grid gap-4 md:grid-cols-4">
        <Link href="/admin/tables">
          <SurfaceCard surface="obsidian" className="h-full space-y-2 transition-colors hover:border-gold">
            <Grid2x2 className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold text-white">Table QR Codes</h2>
            <p className="text-xs text-stone-light">
              View & test live customer QR dine-in links.
            </p>
          </SurfaceCard>
        </Link>

        <a href={posUrl} target="_blank" rel="noreferrer">
          <SurfaceCard surface="obsidian" className="h-full space-y-2 transition-colors hover:border-gold">
            <MonitorSmartphone className="h-5 w-5 text-gold" />
            <h2 className="flex items-center gap-1 font-display text-sm font-bold text-white">
              <span>POS Terminal</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
            </h2>
            <p className="text-xs text-stone-light">
              Open touchscreen billing, split checks & ESC/POS.
            </p>
          </SurfaceCard>
        </a>

        <a href={kdsUrl} target="_blank" rel="noreferrer">
          <SurfaceCard surface="obsidian" className="h-full space-y-2 transition-colors hover:border-gold">
            <ChefHat className="h-5 w-5 text-gold" />
            <h2 className="flex items-center gap-1 font-display text-sm font-bold text-white">
              <span>Kitchen Display</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
            </h2>
            <p className="text-xs text-stone-light">
              Open real-time station KOT tickets & SLA timers.
            </p>
          </SurfaceCard>
        </a>

        <Link href="/admin/ai-insights">
          <SurfaceCard surface="obsidian" className="h-full space-y-2 transition-colors hover:border-gold">
            <Sparkles className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold text-white">Advisory AI Report</h2>
            <p className="text-xs text-stone-light">
              Forecast 7-day demand & peak dining hours.
            </p>
          </SurfaceCard>
        </Link>
      </div>
    </div>
  );
}