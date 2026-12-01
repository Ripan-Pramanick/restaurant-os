'use server';

import { revalidatePath } from 'next/cache';
import {
  createLoyaltyReward,
  createOrUpdateCustomer,
  createPromoCoupon,
} from '@restaurant-os/business-logic';
import { rupeesToPaise } from '@restaurant-os/types';
import { getServerSupabaseAndContext } from '@/lib/server-context';

export interface CrmActionResponse {
  ok: boolean;
  error?: string;
}

export async function createCustomerAction(input: {
  fullName: string;
  phone: string;
  email?: string;
  birthDate?: string;
  referredByCode?: string;
}): Promise<CrmActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await createOrUpdateCustomer(supabase, ctx, {
      tenantId: ctx.tenantId,
      fullName: input.fullName,
      phone: input.phone,
      ...(input.email ? { email: input.email } : {}),
      ...(input.birthDate ? { birthDate: input.birthDate } : {}),
      ...(input.referredByCode ? { referredByCode: input.referredByCode } : {}),
    });

    revalidatePath('/admin/crm');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to save customer' };
  }
}

export async function createRewardAction(input: {
  name: string;
  pointsRequired: number;
  discountRupees: number;
}): Promise<CrmActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await createLoyaltyReward(supabase, ctx, {
      tenantId: ctx.tenantId,
      name: input.name,
      pointsRequired: input.pointsRequired,
      discountPaise: rupeesToPaise(input.discountRupees),
      discountBps: 0,
    });

    revalidatePath('/admin/crm');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create reward' };
  }
}

export async function createCouponAction(input: {
  code: string;
  discountRupees: number;
  minOrderRupees: number;
  isBirthdayOnly: boolean;
}): Promise<CrmActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await createPromoCoupon(supabase, ctx, {
      tenantId: ctx.tenantId,
      code: input.code,
      discountPaise: rupeesToPaise(input.discountRupees),
      discountBps: 0,
      minOrderPaise: rupeesToPaise(input.minOrderRupees),
      isBirthdayOnly: input.isBirthdayOnly,
    });

    revalidatePath('/admin/crm');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create coupon' };
  }
}