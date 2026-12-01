'use server';

import { revalidatePath } from 'next/cache';
import {
  captureInvoicePayment,
  createBillInvoice,
  createPosOrder,
  mergeOrTransferTable,
} from '@restaurant-os/payment-engine';
import type { OrderChannel, Paise, PaymentMethod, PaymentStatus, UUID } from '@restaurant-os/types';
import { getPosServerContext, resolvePosBranchId } from '@/lib/server-context';

export interface PosActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function submitPosOrderAction(input: {
  idempotencyKey: string;
  channel: OrderChannel;
  tableId?: UUID;
  items: Array<{ menuItemId: UUID; quantity: number; specialInstructions?: string }>;
  discountPaise: number;
  isPriority: boolean;
  specialNotes?: string;
}): Promise<
  PosActionResult<{
    order_id: UUID;
    order_number: string;
    total_paise: Paise;
    table_session_id: UUID | null;
  }>
> {
  try {
    const { supabase, ctx } = await getPosServerContext();
    const branchId = await resolvePosBranchId(supabase, ctx);

    const mappedChannel =
      input.channel === 'qr_table' ? 'pos_dine_in' : input.channel;

    const result = await createPosOrder(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      idempotencyKey: input.idempotencyKey,
      channel: mappedChannel,
      ...(input.tableId ? { tableId: input.tableId } : {}),
      items: input.items.map((i) => ({
        menuItemId: i.menuItemId,
        modifierOptionIds: [],
        quantity: i.quantity,
        ...(i.specialInstructions ? { specialInstructions: i.specialInstructions } : {}),
      })),
      discountPaise: input.discountPaise,
      isPriority: input.isPriority,
      ...(input.specialNotes ? { specialNotes: input.specialNotes } : {}),
      deliveryFeePaise: 0,
      isCod: false,
    });

    revalidatePath('/');
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to place POS order',
    };
  }
}

export async function mergeTransferTablesAction(input: {
  sourceTableId: UUID;
  targetTableId: UUID;
  mode: 'transfer' | 'merge';
}): Promise<PosActionResult<{ target_table_number: string }>> {
  try {
    const { supabase, ctx } = await getPosServerContext();
    const branchId = await resolvePosBranchId(supabase, ctx);

    const res = await mergeOrTransferTable(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      sourceTableId: input.sourceTableId,
      targetTableId: input.targetTableId,
      mode: input.mode,
    });

    revalidatePath('/');
    return { ok: true, data: { target_table_number: res.target_table_number } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Table action failed',
    };
  }
}

export async function generateAndPayBillAction(input: {
  tableSessionId?: UUID;
  orderId?: UUID;
  extraDiscountPaise: number;
  tipPaise: number;
  paymentIdempotencyKey: string;
  method: Exclude<PaymentMethod, 'split'>;
  amountPaise: number;
  tenderedPaise?: number;
}): Promise<
  PosActionResult<{
    invoice_id: UUID;
    invoice_number: string;
    grand_total_paise: Paise;
    payment_status: PaymentStatus;
    remaining_paise: Paise;
    change_returned_paise: Paise;
  }>
> {
  try {
    const { supabase, ctx } = await getPosServerContext();
    const branchId = await resolvePosBranchId(supabase, ctx);

    const invoice = await createBillInvoice(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      ...(input.tableSessionId ? { tableSessionId: input.tableSessionId } : {}),
      ...(input.orderId ? { orderId: input.orderId } : {}),
      extraDiscountPaise: input.extraDiscountPaise,
      tipPaise: input.tipPaise,
    });

    const settled = await captureInvoicePayment(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      invoiceId: invoice.invoice_id,
      idempotencyKey: input.paymentIdempotencyKey,
      method: input.method,
      amountPaise: input.amountPaise,
      ...(input.tenderedPaise !== undefined ? { tenderedPaise: input.tenderedPaise } : {}),
    });

    revalidatePath('/');
    return {
      ok: true,
      data: {
        invoice_id: invoice.invoice_id,
        invoice_number: invoice.invoice_number,
        grand_total_paise: invoice.grand_total_paise,
        payment_status: settled.payment_status,
        remaining_paise: settled.remaining_paise,
        change_returned_paise: settled.change_returned_paise,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Checkout settlement failed',
    };
  }
}

export async function closeCashDrawerShiftAction(input: {
  openingFloatPaise: number;
  countedCashPaise: number;
  closingNotes: string;
}): Promise<PosActionResult<{ variancePaise: number }>> {
  try {
    const { supabase, ctx } = await getPosServerContext();
    const branchId = await resolvePosBranchId(supabase, ctx);

    const { data: openShift } = await supabase
      .from('pos_drawer_shifts')
      .select('id, expected_cash_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('status', 'open')
      .order('opened_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (openShift) {
      const variance = input.countedCashPaise - Number(openShift.expected_cash_paise ?? 0);
      await supabase
        .from('pos_drawer_shifts')
        .update({
          status: 'closed',
          counted_cash_paise: input.countedCashPaise,
          variance_paise: variance,
          closing_notes: input.closingNotes || null,
          closed_at: new Date().toISOString(),
        })
        .eq('id', openShift.id);

      revalidatePath('/');
      return { ok: true, data: { variancePaise: variance } };
    }

    // Open a new shift if none was active
    await supabase.from('pos_drawer_shifts').insert({
      tenant_id: ctx.tenantId,
      branch_id: branchId,
      cashier_user_id: ctx.userId,
      status: 'open',
      opening_float_paise: input.openingFloatPaise,
      expected_cash_paise: input.openingFloatPaise,
    });

    revalidatePath('/');
    return { ok: true, data: { variancePaise: 0 } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Cash drawer operation failed',
    };
  }
}