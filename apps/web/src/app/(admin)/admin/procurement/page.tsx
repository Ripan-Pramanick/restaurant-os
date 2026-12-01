import { listBranchInventoryBalances } from '@restaurant-os/inventory-engine';
import type { UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { ProcurementClient } from './ProcurementClient';

export default async function RecipesAndProcurementPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  const [ingredients, { data: menuItems }, { data: suppliers }, { data: purchaseOrders }] =
    await Promise.all([
      listBranchInventoryBalances(supabase, ctx, branchId),
      supabase
        .from('menu_items')
        .select('id, name_en')
        .eq('tenant_id', ctx.tenantId)
        .order('name_en', { ascending: true }),
      supabase
        .from('suppliers')
        .select('id, name, contact_person, phone')
        .eq('tenant_id', ctx.tenantId)
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase
        .from('purchase_orders')
        .select('id, po_number, status, total_paise, created_at, suppliers!inner(name)')
        .eq('tenant_id', ctx.tenantId)
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

  return (
    <ProcurementClient
      ingredients={ingredients}
      menuItems={(menuItems ?? []).map((m) => ({
        id: m.id as UUID,
        nameEn: m.name_en as string,
      }))}
      suppliers={(suppliers ?? []).map((s) => ({
        id: s.id as UUID,
        name: s.name as string,
        contactPerson: (s.contact_person as string | null) ?? null,
        phone: (s.phone as string | null) ?? null,
      }))}
      purchaseOrders={(purchaseOrders ?? []).map((po) => {
        const sup = po.suppliers as unknown as { name: string };
        return {
          id: po.id as UUID,
          poNumber: po.po_number as string,
          status: po.status as string,
          totalPaise: Number(po.total_paise ?? 0),
          supplierName: sup?.name ?? 'Supplier',
        };
      })}
    />
  );
}