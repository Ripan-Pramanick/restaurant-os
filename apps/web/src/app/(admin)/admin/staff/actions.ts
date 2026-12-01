'use server';

import { revalidatePath } from 'next/cache';
import {
  generateStaffSalaryRecord,
  recordStaffAttendance,
  scheduleStaffShift,
} from '@restaurant-os/business-logic';
import { rupeesToPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export interface StaffActionResponse {
  ok: boolean;
  error?: string;
}

export async function scheduleShiftAction(input: {
  staffProfileId: UUID;
  shiftDate: string;
  startTime: string;
  endTime: string;
  notes?: string;
}): Promise<StaffActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await scheduleStaffShift(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      staffProfileId: input.staffProfileId,
      shiftDate: input.shiftDate,
      startTime: input.startTime,
      endTime: input.endTime,
      ...(input.notes ? { notes: input.notes } : {}),
    });

    revalidatePath('/admin/staff');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to schedule shift' };
  }
}

export async function clockAttendanceAction(
  staffProfileId: UUID,
  action: 'clock_in' | 'clock_out'
): Promise<StaffActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await recordStaffAttendance(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      staffProfileId,
      action,
    });

    revalidatePath('/admin/staff');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Attendance punch failed' };
  }
}

export async function generateSalaryAction(input: {
  staffProfileId: UUID;
  salaryMonth: string;
  daysPresent: number;
  bonusRupees: number;
  deductionsRupees: number;
}): Promise<StaffActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await generateStaffSalaryRecord(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      staffProfileId: input.staffProfileId,
      salaryMonth: input.salaryMonth,
      daysPresent: input.daysPresent,
      bonusPaise: rupeesToPaise(input.bonusRupees),
      deductionsPaise: rupeesToPaise(input.deductionsRupees),
    });

    revalidatePath('/admin/staff');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Payroll generation failed' };
  }
}