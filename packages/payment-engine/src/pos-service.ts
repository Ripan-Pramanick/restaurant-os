import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import type { Paise, PaymentStatus, TenantContext, UUID } from '@restaurant-os/types';
import {
  generateInvoiceSchema,
  mergeTransferTablesSchema,
  processRefundSchema,
  recordPaymentSchema,
  submitPosOrderSchema,
  type GenerateInvoiceInput,
  type MergeTransferTablesInput,
  type ProcessRefundInput,
  type RecordPaymentInput,
  type SubmitPosOrderInput,
} from '@restaurant-os/validation';

export async function createPosOrder(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: SubmitPosOrderInput
): Promise<{
  order_id: UUID;
  order_number: string;
  total_paise: Paise;
  table_session_id: UUID | null;
  deduplicated: boolean;
}> {
  const input = submitPosOrderSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'orders:manage');

  const { data, error } = await supabase.rpc('submit_pos_order', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_actor_user_id: ctx.userId,
    p_idempotency_key: input.idempotencyKey,
    p_channel: input.channel,
    p_table_id: input.tableId ?? null,
    p_items: input.items,
    p_discount_paise: input.discountPaise,
    p_is_priority: input.isPriority,
    p_special_notes: input.specialNotes ?? null,
    p_customer_phone: input.customerPhone ?? null,
    p_customer_name: input.customerName ?? null,
    p_delivery_address: input.deliveryAddress ?? null,
    p_delivery_fee_paise: input.deliveryFeePaise,
    p_is_cod: input.isCod,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create POS order.');
  }

  return data as {
    order_id: UUID;
    order_number: string;
    total_paise: Paise;
    table_session_id: UUID | null;
    deduplicated: boolean;
  };
}

export async function mergeOrTransferTable(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: MergeTransferTablesInput
): Promise<{ ok: boolean; target_table_number: string }> {
  const input = mergeTransferTablesSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'tables:manage');

  const { data, error } = await supabase.rpc('merge_or_transfer_tables', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_source_table_id: input.sourceTableId,
    p_target_table_id: input.targetTableId,
    p_mode: input.mode,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Table transfer/merge failed.');
  }

  return data as { ok: boolean; target_table_number: string };
}

export async function createBillInvoice(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: GenerateInvoiceInput
): Promise<{
  invoice_id: UUID;
  invoice_number: string;
  grand_total_paise: Paise;
  amount_paid_paise: Paise;
  payment_status: PaymentStatus;
}> {
  const input = generateInvoiceSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'billing:operate');

  const { data, error } = await supabase.rpc('generate_session_invoice', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_cashier_user_id: ctx.userId,
    p_table_session_id: input.tableSessionId ?? null,
    p_order_id: input.orderId ?? null,
    p_extra_discount_paise: input.extraDiscountPaise,
    p_tip_paise: input.tipPaise,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to generate invoice.');
  }

  return data as {
    invoice_id: UUID;
    invoice_number: string;
    grand_total_paise: Paise;
    amount_paid_paise: Paise;
    payment_status: PaymentStatus;
  };
}

export async function captureInvoicePayment(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: RecordPaymentInput
): Promise<{
  payment_id: UUID;
  invoice_id: UUID;
  payment_status: PaymentStatus;
  amount_paid_paise: Paise;
  remaining_paise: Paise;
  change_returned_paise: Paise;
  deduplicated: boolean;
}> {
  const input = recordPaymentSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'billing:operate');

  const { data, error } = await supabase.rpc('record_invoice_payment', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_invoice_id: input.invoiceId,
    p_idempotency_key: input.idempotencyKey,
    p_method: input.method,
    p_amount_paise: input.amountPaise,
    p_tendered_paise: input.tenderedPaise ?? null,
    p_gateway_order_id: input.gatewayOrderId ?? null,
    p_gateway_payment_id: input.gatewayPaymentId ?? null,
    p_gateway_signature: input.gatewaySignature ?? null,
    p_processed_by_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Payment capture failed.');
  }

  return data as {
    payment_id: UUID;
    invoice_id: UUID;
    payment_status: PaymentStatus;
    amount_paid_paise: Paise;
    remaining_paise: Paise;
    change_returned_paise: Paise;
    deduplicated: boolean;
  };
}

export async function issuePaymentRefund(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: ProcessRefundInput
): Promise<{ refund_id: UUID; invoice_payment_status: PaymentStatus }> {
  const input = processRefundSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'billing:refund');

  const { data, error } = await supabase.rpc('process_payment_refund', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_payment_id: input.paymentId,
    p_idempotency_key: input.idempotencyKey,
    p_amount_paise: input.amountPaise,
    p_reason: input.reason,
    p_approved_by_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Refund failed.');
  }

  return data as { refund_id: UUID; invoice_payment_status: PaymentStatus };
}