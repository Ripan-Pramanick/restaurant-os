import { AuthorizationError } from '@restaurant-os/auth';
import { formatINR, toPaise, type TenantStatus, type UUID } from '@restaurant-os/types';
import { StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { getServerSupabaseAndContext } from '@/lib/server-context';

export default async function PlatformSuperAdminPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  if (!ctx.isPlatformAdmin) {
    throw new AuthorizationError('Platform Super Admin access denied.', 403);
  }

  const [{ data: tenants }, { data: plans }, { data: allOrders }] = await Promise.all([
    supabase
      .from('tenants')
      .select(
        `
        id,
        slug,
        name,
        owner_email,
        status,
        created_at,
        subscriptions(status, billing_interval, plans(name, price_monthly_paise)),
        branches(id)
      `
      )
      .order('created_at', { ascending: false }),
    supabase.from('plans').select('id, code, name, price_monthly_paise, max_branches'),
    supabase.from('orders').select('total_paise').neq('status', 'cancelled'),
  ]);

  const platformGmvPaise = (allOrders ?? []).reduce(
    (sum, o) => sum + Number(o.total_paise ?? 0),
    0
  );

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-8 px-6 py-10 text-white">
      <header className="flex items-center justify-between border-b border-obsidian-border pb-6">
        <div>
          <StatusBadge tone="gold">SaaS Platform Super Admin</StatusBadge>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
            RESTAURANT OS • Multi-Tenant Control Plane
          </h1>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase text-stone">Platform Gross Merchandise Value</p>
          <p className="font-display text-2xl font-bold text-gold">
            {formatINR(toPaise(platformGmvPaise))}
          </p>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {(plans ?? []).map((p) => (
          <SurfaceCard key={p.id as UUID} surface="obsidian" className="space-y-1">
            <StatusBadge tone="gold">{(p.code as string).toUpperCase()}</StatusBadge>
            <h2 className="pt-2 font-display text-lg font-bold">{p.name as string}</h2>
            <p className="font-display text-xl font-semibold text-gold">
              {formatINR(toPaise(Number(p.price_monthly_paise ?? 0)))} / mo
            </p>
            <p className="text-xs text-stone-light">Up to {p.max_branches as number} Branches</p>
          </SurfaceCard>
        ))}
      </div>

      <SurfaceCard surface="obsidian" className="overflow-x-auto">
        <h2 className="mb-4 font-display text-lg font-semibold">
          Registered Restaurant Tenants ({(tenants ?? []).length})
        </h2>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-obsidian-border text-stone">
            <tr>
              <th className="py-2.5">Tenant</th>
              <th className="py-2.5">Owner Email</th>
              <th className="py-2.5">Outlets</th>
              <th className="py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-obsidian-border">
            {(tenants ?? []).map((t) => {
              const status = t.status as TenantStatus;
              const branches = Array.isArray(t.branches) ? t.branches : [];
              return (
                <tr key={t.id as UUID}>
                  <td className="py-3 font-semibold text-white">
                    {t.name as string} <span className="font-mono text-stone">({t.slug as string})</span>
                  </td>
                  <td className="py-3 text-stone-light">{t.owner_email as string}</td>
                  <td className="py-3">{branches.length}</td>
                  <td className="py-3">
                    <StatusBadge tone={status === 'active' || status === 'trial' ? 'emerald' : 'crimson'}>
                      {status.toUpperCase()}
                    </StatusBadge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </SurfaceCard>
    </main>
  );
}