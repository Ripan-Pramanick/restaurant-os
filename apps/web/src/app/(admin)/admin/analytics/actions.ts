'use server';

import { revalidatePath } from 'next/cache';
import { recordBranchExpense } from '@restaurant-os/business-logic';
import { rupeesToPaise } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export async function recordExpenseAction(input: {
  category:
    | 'ingredients'
    | 'utilities'
    | 'rent'
    | 'maintenance'
    | 'marketing'
    | 'packaging'
    | 'payroll'
    | 'other';
  title: string;
  vendorName?: string;
  amountRupees: number;
  expenseDate: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await recordBranchExpense(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      category: input.category,
      title: input.title,
      ...(input.vendorName ? { vendorName: input.vendorName } : {}),
      amountPaise: rupeesToPaise(input.amountRupees),
      paymentMethod: 'cash',
      expenseDate: input.expenseDate,
    });

    revalidatePath('/admin/analytics');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to record expense' };
  }
}