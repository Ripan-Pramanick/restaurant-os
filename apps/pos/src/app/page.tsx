import { toPaise, type Paise, type TableStatus, type UUID } from '@restaurant-os/types';
import { getPosServerContext, resolvePosBranchId } from '@/lib/server-context';
import { PosTerminalClient, type PosMenuDish, type PosTableNode } from './PosTerminalClient';

export const dynamic = 'force-dynamic';

export default async function PosTerminalPage() {
  const { supabase, ctx } = await getPosServerContext();
  const branchId = await resolvePosBranchId(supabase, ctx);

  const [
    { data: tenant },
    { data: branch },
    { data: rawTables },
    { data: rawSessions },
    { data: rawOrders },
    { data: rawCategories },
    { data: rawDishes },
  ] = await Promise.all([
    supabase.from('tenants').select('name, gstin').eq('id', ctx.tenantId).single(),
    supabase
      .from('branches')
      .select('name, address_line1, city')
      .eq('id', branchId)
      .single(),
    supabase
      .from('restaurant_tables')
      .select('id, table_number, floor_zone, capacity, status')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('is_active', true)
      .order('table_number', { ascending: true }),
    supabase
      .from('table_sessions')
      .select('id, table_id')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .in('status', ['open', 'bill_requested']),
    supabase
      .from('orders')
      .select('table_session_id, total_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('payment_status', 'unpaid')
      .neq('status', 'cancelled'),
    supabase
      .from('menu_categories')
      .select('id, name_en')
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('menu_items')
      .select('id, category_id, name_en, base_price_paise, tax_rate_bps, is_available, menu_categories!inner(name_en)')
      .eq('tenant_id', ctx.tenantId)
      .order('sort_order', { ascending: true }),
  ]);

  const sessionByTable = new Map<UUID, UUID>();
  for (const s of rawSessions ?? []) {
    sessionByTable.set(s.table_id as UUID, s.id as UUID);
  }

  const runningBySession = new Map<UUID, number>();
  for (const o of rawOrders ?? []) {
    if (!o.table_session_id) continue;
    const sid = o.table_session_id as UUID;
    runningBySession.set(sid, (runningBySession.get(sid) ?? 0) + Number(o.total_paise ?? 0));
  }

  const tables: PosTableNode[] = (rawTables ?? []).map((t) => {
    const tid = t.id as UUID;
    const sid = sessionByTable.get(tid) ?? null;
    return {
      id: tid,
      tableNumber: t.table_number as string,
      floorZone: t.floor_zone as string,
      capacity: Number(t.capacity ?? 4),
      status: t.status as TableStatus,
      activeSessionId: sid,
      runningTotalPaise: toPaise(sid ? (runningBySession.get(sid) ?? 0) : 0),
    };
  });

  const dishes: PosMenuDish[] = (rawDishes ?? []).map((d) => {
    const cat = d.menu_categories as unknown as { name_en: string };
    return {
      id: d.id as UUID,
      categoryId: d.category_id as UUID,
      categoryName: cat?.name_en ?? 'Menu',
      nameEn: d.name_en as string,
      basePricePaise: d.base_price_paise as Paise,
      taxRateBps: Number(d.tax_rate_bps ?? 500),
      isAvailable: Boolean(d.is_available),
    };
  });

  return (
    <PosTerminalClient
      branchId={branchId}
      tenantName={tenant?.name ?? ctx.tenantName}
      gstin={(tenant?.gstin as string | null) ?? null}
      branchName={branch?.name ?? 'Main Branch'}
      branchAddress={`${branch?.address_line1 ?? ''}, ${branch?.city ?? ''}`}
      cashierEmail={ctx.email}
      tables={tables}
      categories={(rawCategories ?? []).map((c) => ({
        id: c.id as UUID,
        nameEn: c.name_en as string,
      }))}
      dishes={dishes}
    />
  );
}