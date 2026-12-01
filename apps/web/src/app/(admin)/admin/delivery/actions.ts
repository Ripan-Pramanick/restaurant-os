'use server';

import { revalidatePath } from 'next/cache';
import { advanceDeliveryDispatch, assignDeliveryRider } from '@restaurant-os/business-logic';
import { rupeesToPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export interface DeliveryActionResponse {
  ok: boolean;
  error?: string;
}

export async function assignDeliveryPartnerAction(input: {
  deliveryOrderId: UUID;
  riderStaffId?: UUID;
  externalPartnerName?: string;
  riderPhone?: string;
}): Promise<DeliveryActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await assignDeliveryRider(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      deliveryOrderId: input.deliveryOrderId,
      ...(input.riderStaffId ? { riderStaffId: input.riderStaffId } : {}),
      ...(input.externalPartnerName ? { externalPartnerName: input.externalPartnerName } : {}),
      ...(input.riderPhone ? { riderPhone: input.riderPhone } : {}),
    });

    revalidatePath('/admin/delivery');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Rider assignment failed' };
  }
}

export async function advanceDeliveryStatusAction(input: {
  deliveryOrderId: UUID;
  nextStatus: 'picked_up' | 'out_for_delivery' | 'delivered' | 'failed' | 'cancelled';
  codCollectedRupees?: number;
}): Promise<DeliveryActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await advanceDeliveryDispatch(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      deliveryOrderId: input.deliveryOrderId,
      nextStatus: input.nextStatus,
      codCollectedPaise: rupeesToPaise(input.codCollectedRupees ?? 0),
    });

    revalidatePath('/admin/delivery');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Status update failed' };
  }
}