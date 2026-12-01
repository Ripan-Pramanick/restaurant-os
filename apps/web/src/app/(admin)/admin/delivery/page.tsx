import { summarizeDeliveryOperations } from '@restaurant-os/business-logic';
import { toPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { DeliveryDispatchClient } from './DeliveryDispatchClient';

export default async function DeliveryManagementPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  const [{ data: deliveryRows }, { data: staffRows }] = await Promise.all([
    supabase
      .from('delivery_orders')
      .select(
        `
        id,
        status,
        delivery_address_snapshot,
        delivery_fee_paise,
        is_cod,
        cod_collected_paise,
        created_at,
        orders!inner(order_number, total_paise, customers(full_name, phone)),
        delivery_assignments(external_partner_name, rider_phone, staff_profiles(employee_code))
      `
      )
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('staff_profiles')
      .select('id, employee_code, designation, memberships!inner(profiles!inner(full_name))')
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true),
  ]);

  const mappedDeliveries = (deliveryRows ?? []).map((row) => {
    const ord = row.orders as unknown as {
      order_number: string;
      total_paise: number;
      customers: { full_name: string; phone: string } | null;
    };
    const assignments = Array.isArray(row.delivery_assignments) ? row.delivery_assignments : [];
    const latestAssign = assignments[assignments.length - 1] as
      | {
          external_partner_name: string | null;
          rider_phone: string | null;
          staff_profiles: { employee_code: string } | null;
        }
      | undefined;

    const addrObj = (row.delivery_address_snapshot ?? {}) as Record<string, string>;
    const addressText = [addrObj.address_line1 ?? addrObj.addressLine1, addrObj.city, addrObj.postalCode]
      .filter(Boolean)
      .join(', ');

    return {
      id: row.id as UUID,
      orderNumber: ord.order_number,
      customerName: ord.customers?.full_name ?? 'Delivery Guest',
      customerPhone: ord.customers?.phone ?? '—',
      addressText: addressText || 'Counter Delivery Address',
      status: row.status as string,
      deliveryFeePaise: toPaise(Number(row.delivery_fee_paise ?? 0)),
      orderTotalPaise: toPaise(Number(ord.total_paise ?? 0)),
      isCod: Boolean(row.is_cod),
      codCollectedPaise: toPaise(Number(row.cod_collected_paise ?? 0)),
      assignedPartnerLabel: latestAssign
        ? latestAssign.external_partner_name ??
          `Rider ${latestAssign.staff_profiles?.employee_code ?? ''}`
        : null,
    };
  });

  const metrics = summarizeDeliveryOperations(mappedDeliveries);

  const riders = (staffRows ?? []).map((s) => {
    const mem = s.memberships as unknown as { profiles: { full_name: string } };
    return {
      id: s.id as UUID,
      label: `${mem.profiles.full_name} (${s.employee_code})`,
    };
  });

  return (
    <DeliveryDispatchClient
      deliveries={mappedDeliveries}
      riders={riders}
      metrics={metrics}
    />
  );
}