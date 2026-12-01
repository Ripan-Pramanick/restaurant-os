'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServiceClient } from '@restaurant-os/database';
import type { UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext } from '@/lib/server-context';

export interface PurgeHistoryStats {
  orders_deleted: number;
  tickets_deleted: number;
  payments_deleted: number;
  sessions_deleted: number;
  tables_reset: number;
}

export async function updateRestaurantSettingsAction(input: {
  branchId: UUID;
  allowCashOnQr: boolean;
  allowOnlineQrPayment: boolean;
  autoAcceptQrOrders: boolean;
  serviceChargeBps: number;
  invoicePrefix: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    if (!ctx.isPlatformAdmin && !['owner', 'admin', 'manager'].includes(ctx.roleCode)) {
      return { ok: false, error: 'Only owners or managers can update outlet settings.' };
    }

    const { error } = await supabase
      .from('restaurant_settings')
      .upsert(
        {
          tenant_id: ctx.tenantId,
          branch_id: input.branchId,
          allow_cash_on_qr: input.allowCashOnQr,
          allow_online_qr_payment: input.allowOnlineQrPayment,
          auto_accept_qr_orders: input.autoAcceptQrOrders,
          service_charge_bps: Math.max(0, Math.min(3000, Math.round(input.serviceChargeBps))),
          invoice_prefix: input.invoicePrefix.trim() || 'INV',
        },
        { onConflict: 'branch_id' }
      );

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath('/admin/settings');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save outlet settings.',
    };
  }
}

export async function purgeAllHistoryAction(
  confirmationText: string
): Promise<{ ok: boolean; data?: PurgeHistoryStats; error?: string }> {
  try {
    if (confirmationText.trim().toUpperCase() !== 'DELETE') {
      return { ok: false, error: 'Confirm করতে বক্সে DELETE লিখুন।' };
    }

    const { ctx } = await getServerSupabaseAndContext();
    if (!ctx.isPlatformAdmin && !['owner', 'admin'].includes(ctx.roleCode)) {
      return { ok: false, error: 'শুধুমাত্র Owner বা Admin সব হিস্ট্রি ডিলিট করতে পারবেন।' };
    }

    const serviceSupabase = createSupabaseServiceClient();
    const { data, error } = await serviceSupabase.rpc('purge_tenant_operational_history', {
      p_tenant_id: ctx.tenantId,
      p_actor_user_id: ctx.userId,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/tables');
    revalidatePath('/admin/analytics');
    revalidatePath('/admin/inventory');
    revalidatePath('/admin/settings');

    return {
      ok: true,
      data: data as PurgeHistoryStats,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to purge database history.',
    };
  }
}