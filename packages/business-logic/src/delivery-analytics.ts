import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission, AuthorizationError } from '@restaurant-os/auth';
import { toPaise, type Paise, type TenantContext, type UUID } from '@restaurant-os/types';
import {
  assignDeliveryPartnerSchema,
  recordBranchExpenseSchema,
  updateDeliveryDispatchSchema,
  updatePlatformTenantStatusSchema,
  type AssignDeliveryPartnerInput,
  type RecordBranchExpenseInput,
  type UpdateDeliveryDispatchInput,
  type UpdatePlatformTenantStatusInput,
} from '@restaurant-os/validation';

export interface BranchProfitAndLossSummary {
  grossSalesPaise: Paise;
  discountsPaise: Paise;
  netRevenueExTaxPaise: Paise;
  taxesCollectedPaise: Paise;
  refundsPaise: Paise;
  operatingExpensesPaise: Paise;
  estimatedNetProfitPaise: Paise;
  netMarginPercent: number;
}

/**
 * Pure integer paise Profit & Loss calculation for branch financial reports.
 */
export function calculateBranchProfitAndLossPaise(params: {
  grossSalesPaise: Paise;
  discountsPaise: Paise;
  taxesCollectedPaise: Paise;
  refundsPaise: Paise;
  operatingExpensesPaise: Paise;
}): BranchProfitAndLossSummary {
  const netRevenueExTax = Math.max(
    0,
    params.grossSalesPaise - params.discountsPaise - params.refundsPaise
  );
  const netProfit = netRevenueExTax - params.operatingExpensesPaise;
  const netMarginPercent =
    netRevenueExTax > 0 ? Math.round((netProfit / netRevenueExTax) * 1000) / 10 : 0;

  return {
    grossSalesPaise: params.grossSalesPaise,
    discountsPaise: params.discountsPaise,
    netRevenueExTaxPaise: toPaise(netRevenueExTax),
    taxesCollectedPaise: params.taxesCollectedPaise,
    refundsPaise: params.refundsPaise,
    operatingExpensesPaise: params.operatingExpensesPaise,
    estimatedNetProfitPaise: toPaise(netProfit),
    netMarginPercent,
  };
}

export interface DeliveryReportMetrics {
  totalDeliveries: number;
  deliveredCount: number;
  activeInTransitCount: number;
  totalDeliveryFeesPaise: Paise;
  totalCodExpectedPaise: Paise;
  totalCodCollectedPaise: Paise;
  pendingCodVariancePaise: Paise;
}

export function summarizeDeliveryOperations(
  rows: Array<{
    status: string;
    deliveryFeePaise: Paise;
    isCod: boolean;
    orderTotalPaise: Paise;
    codCollectedPaise: Paise;
  }>
): DeliveryReportMetrics {
  let deliveredCount = 0;
  let activeInTransitCount = 0;
  let totalFees = 0;
  let codExpected = 0;
  let codCollected = 0;

  for (const row of rows) {
    if (row.status === 'cancelled') continue;
    totalFees += row.deliveryFeePaise;

    if (row.status === 'delivered') {
      deliveredCount += 1;
    } else if (['pending_assignment', 'assigned', 'picked_up', 'out_for_delivery'].includes(row.status)) {
      activeInTransitCount += 1;
    }

    if (row.isCod) {
      codExpected += row.orderTotalPaise;
      codCollected += row.codCollectedPaise;
    }
  }

  return {
    totalDeliveries: rows.filter((r) => r.status !== 'cancelled').length,
    deliveredCount,
    activeInTransitCount,
    totalDeliveryFeesPaise: toPaise(totalFees),
    totalCodExpectedPaise: toPaise(codExpected),
    totalCodCollectedPaise: toPaise(codCollected),
    pendingCodVariancePaise: toPaise(Math.max(0, codExpected - codCollected)),
  };
}

export async function assignDeliveryRider(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: AssignDeliveryPartnerInput
): Promise<{ assignment_id: UUID; status: string }> {
  const input = assignDeliveryPartnerSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'delivery:manage');

  const { data, error } = await supabase.rpc('assign_delivery_partner', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_delivery_order_id: input.deliveryOrderId,
    p_rider_staff_id: input.riderStaffId ?? null,
    p_external_partner_name: input.externalPartnerName ?? null,
    p_rider_phone: input.riderPhone ?? null,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to assign delivery partner.');
  }

  return data as { assignment_id: UUID; status: string };
}

export async function advanceDeliveryDispatch(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: UpdateDeliveryDispatchInput
): Promise<{ status: string }> {
  const input = updateDeliveryDispatchSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'delivery:manage');

  const { data, error } = await supabase.rpc('update_delivery_dispatch_status', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_delivery_order_id: input.deliveryOrderId,
    p_next_status: input.nextStatus,
    p_cod_collected_paise: input.codCollectedPaise,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update delivery dispatch status.');
  }

  return data as { status: string };
}

export async function recordBranchExpense(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: RecordBranchExpenseInput
): Promise<{ expenseId: UUID }> {
  const input = recordBranchExpenseSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'settings:manage');

  const { data, error } = await supabase
    .from('branch_expenses')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      category: input.category,
      title: input.title,
      vendor_name: input.vendorName ?? null,
      amount_paise: input.amountPaise,
      payment_method: input.paymentMethod,
      expense_date: input.expenseDate,
      notes: input.notes ?? null,
      recorded_by_user_id: ctx.userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to record expense: ${error?.message ?? 'Unknown error'}`);
  }

  return { expenseId: data.id as UUID };
}

export async function updateTenantStatusAsSuperAdmin(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: UpdatePlatformTenantStatusInput
): Promise<void> {
  if (!ctx.isPlatformAdmin) {
    throw new AuthorizationError('Platform Super Admin privileges required.', 403);
  }
  const input = updatePlatformTenantStatusSchema.parse(rawInput);

  const { error } = await supabase
    .from('tenants')
    .update({ status: input.nextStatus })
    .eq('id', input.targetTenantId);

  if (error) {
    throw new Error(`Failed to update tenant status: ${error.message}`);
  }

  await supabase.from('audit_logs').insert({
    tenant_id: input.targetTenantId,
    actor_user_id: ctx.userId,
    action: 'platform.tenant_status_updated',
    resource_type: 'tenant',
    resource_id: input.targetTenantId,
    after_state: { status: input.nextStatus },
  });
}