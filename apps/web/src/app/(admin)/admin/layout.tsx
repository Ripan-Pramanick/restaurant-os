import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  BarChart3,
  Bike,
  Boxes,
  Building2,
  ChefHat,
  ExternalLink,
  Grid2x2,
  HeartHandshake,
  LayoutDashboard,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { StatusBadge } from '@restaurant-os/ui';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { SignOutButton } from './SignOutButton';

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/tables', label: 'Floor Plan & QR', icon: Grid2x2 },
  { href: '/admin/menu', label: 'Menu Studio', icon: UtensilsCrossed },
  { href: '/admin/inventory', label: 'Inventory & Ledger', icon: Boxes },
  { href: '/admin/procurement', label: 'Recipes & Suppliers', icon: Truck },
  { href: '/admin/delivery', label: 'Delivery Dispatch', icon: Bike },
  { href: '/admin/analytics', label: 'Analytics & P&L', icon: BarChart3 },
  { href: '/admin/ai-insights', label: 'AI Insights', icon: Sparkles },
  { href: '/admin/staff', label: 'Staff & Payroll', icon: Users },
  { href: '/admin/crm', label: 'CRM & Loyalty', icon: HeartHandshake },
  { href: '/admin/team', label: 'Branches & Roles', icon: Building2 },
  { href: '/admin/settings', label: 'Settings & Storage', icon: Settings },
] as const;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let ctx;
  let branchName = 'Primary Outlet';

  try {
    const resolved = await getServerSupabaseAndContext();
    ctx = resolved.ctx;
    const branchId = await resolveActiveBranchId(resolved.supabase, ctx);

    const { data: branch } = await resolved.supabase
      .from('branches')
      .select('name, code')
      .eq('id', branchId)
      .maybeSingle();

    if (branch?.name) {
      branchName = `${branch.name} (${branch.code})`;
    }
  } catch {
    redirect('/login?next=/admin');
  }

  const posUrl = process.env.NEXT_PUBLIC_POS_APP_URL ?? 'http://localhost:3001';
  const kdsUrl = process.env.NEXT_PUBLIC_KITCHEN_APP_URL ?? 'http://localhost:3002';

  return (
    <div className="flex min-h-screen flex-col bg-obsidian text-white lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-obsidian-border bg-obsidian-elevated p-5 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3">
            <div className="flex shrink-0 items-center justify-center overflow-hidden font-display text-lg font-bold text-obsidian h-14 w-14 shrink-0"><img src="/logo.webp" alt="Logo" className="h-full w-full object-contain" /></div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold tracking-tight text-white">
                {ctx.tenantName}
              </p>
              <p className="truncate text-[11px] text-gold">{branchName}</p>
            </div>
          </div>

          {/* Primary ERP Links */}
          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-stone-light transition-colors hover:bg-obsidian hover:text-white"
                >
                  <Icon className="h-4 w-4 shrink-0 text-gold" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* External Terminal Launchers */}
          <div className="space-y-1.5 border-t border-obsidian-border pt-4">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-stone">
              Live Terminals
            </p>
            <a
              href={posUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-stone-light transition-colors hover:bg-obsidian hover:text-white"
            >
              <span className="flex items-center gap-2">
                <MonitorSmartphone className="h-4 w-4 text-gold" />
                <span>POS Terminal</span>
              </span>
              <ExternalLink className="h-3 w-3 text-stone" />
            </a>
            <a
              href={kdsUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-stone-light transition-colors hover:bg-obsidian hover:text-white"
            >
              <span className="flex items-center gap-2">
                <ChefHat className="h-4 w-4 text-gold" />
                <span>Kitchen Display</span>
              </span>
              <ExternalLink className="h-3 w-3 text-stone" />
            </a>
            {ctx.isPlatformAdmin && (
              <Link
                href="/platform"
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-gold transition-colors hover:bg-obsidian"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Super Admin Control</span>
              </Link>
            )}
          </div>
        </div>

        {/* Operator Footer */}
        <div className="mt-6 space-y-3 border-t border-obsidian-border pt-4">
          <div className="px-1">
            <StatusBadge tone="gold">{ctx.roleCode.toUpperCase()}</StatusBadge>
            <p className="mt-1.5 truncate text-[11px] text-stone-light">{ctx.email}</p>
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Main Content Canvas */}
      <main className="flex-1 overflow-y-auto px-5 py-7 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}