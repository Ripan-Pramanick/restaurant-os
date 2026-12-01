import { randomBytes } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import { toPaise, type Paise, type TenantContext, type UUID } from '@restaurant-os/types';
import {
  clockAttendanceSchema,
  createCouponSchema,
  createCustomerSchema,
  createLoyaltyRewardSchema,
  generateSalaryRecordSchema,
  scheduleShiftSchema,
  type ClockAttendanceInput,
  type CreateCouponInput,
  type CreateCustomerInput,
  type CreateLoyaltyRewardInput,
  type GenerateSalaryRecordInput,
  type ScheduleShiftInput,
} from '@restaurant-os/validation';

export type LoyaltyTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type CustomerSegment = 'new' | 'regular' | 'vip' | 'at_risk';

/**
 * Computes loyalty points earned at 1 point per ₹10 (1000 paise) spent.
 */
export function calculateLoyaltyPointsEarned(orderTotalPaise: Paise): number {
  if (orderTotalPaise < 1000) return 0;
  return Math.floor(orderTotalPaise / 1000);
}

/**
 * Computes proportional points to claw back when an order payment is refunded.
 */
export function calculateLoyaltyPointsReversal(
  refundAmountPaise: Paise,
  currentBalance: number
): number {
  if (refundAmountPaise < 1000 || currentBalance <= 0) return 0;
  const raw = Math.floor(refundAmountPaise / 1000);
  return Math.min(currentBalance, raw);
}

export function computeLoyaltyTier(lifetimePointsEarned: number): LoyaltyTier {
  if (lifetimePointsEarned >= 5000) return 'platinum';
  if (lifetimePointsEarned >= 2000) return 'gold';
  if (lifetimePointsEarned >= 500) return 'silver';
  return 'bronze';
}

export function classifyCustomerSegment(params: {
  totalOrdersCount: number;
  lifetimeSpendPaise: Paise;
  daysSinceLastOrder?: number;
}): CustomerSegment {
  if (
    params.daysSinceLastOrder !== undefined &&
    params.daysSinceLastOrder > 60 &&
    params.totalOrdersCount >= 2
  ) {
    return 'at_risk';
  }
  if (params.lifetimeSpendPaise >= 1500000 || params.totalOrdersCount >= 10) {
    return 'vip';
  }
  if (params.totalOrdersCount >= 2) {
    return 'regular';
  }
  return 'new';
}

/**
 * Calculates integer paise net monthly salary with pro-rata attendance days.
 */
export function calculateNetSalaryPaise(params: {
  monthlySalaryPaise: Paise;
  daysPresent: number;
  workingDaysInMonth?: number;
  bonusPaise: Paise;
  deductionsPaise: Paise;
}): Paise {
  const standardDays = params.workingDaysInMonth ?? 26;
  const effectiveDays = Math.min(standardDays, Math.max(0, params.daysPresent));
  const earnedBase = Math.round((params.monthlySalaryPaise * effectiveDays) / standardDays);
  const net = Math.max(0, earnedBase + params.bonusPaise - params.deductionsPaise);
  return toPaise(net);
}

// ----------------------------------------------------------------------------
// Staff Scheduling, Attendance, Salary & Performance Reports
// ----------------------------------------------------------------------------
export async function scheduleStaffShift(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: ScheduleShiftInput
): Promise<{ shiftId: UUID }> {
  const input = scheduleShiftSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'staff:manage');

  const { data, error } = await supabase
    .from('shifts')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      staff_profile_id: input.staffProfileId,
      shift_date: input.shiftDate,
      start_time: input.startTime,
      end_time: input.endTime,
      notes: input.notes ?? null,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to schedule shift: ${error?.message ?? 'Unknown error'}`);
  }

  return { shiftId: data.id as UUID };
}

export async function recordStaffAttendance(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: ClockAttendanceInput
): Promise<void> {
  const input = clockAttendanceSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'staff:manage');

  const { error } = await supabase.rpc('staff_clock_in_out', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_staff_profile_id: input.staffProfileId,
    p_action: input.action,
    p_actor_user_id: ctx.userId,
  });

  if (error) {
    throw new Error(`Attendance update failed: ${error.message}`);
  }
}

export async function generateStaffSalaryRecord(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: GenerateSalaryRecordInput
): Promise<{ salaryRecordId: UUID; netPayablePaise: Paise }> {
  const input = generateSalaryRecordSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'staff:manage');

  const { data: staff, error: staffErr } = await supabase
    .from('staff_profiles')
    .select('monthly_salary_paise')
    .eq('id', input.staffProfileId)
    .eq('tenant_id', ctx.tenantId)
    .single();

  if (staffErr || !staff) {
    throw new Error('Staff profile not found.');
  }

  const baseSalary = toPaise(Number(staff.monthly_salary_paise ?? 0));
  const netPayable = calculateNetSalaryPaise({
    monthlySalaryPaise: baseSalary,
    daysPresent: input.daysPresent,
    bonusPaise: toPaise(input.bonusPaise),
    deductionsPaise: toPaise(input.deductionsPaise),
  });

  const { data: record, error: recErr } = await supabase
    .from('salary_records')
    .upsert(
      {
        tenant_id: ctx.tenantId,
        branch_id: input.branchId,
        staff_profile_id: input.staffProfileId,
        salary_month: input.salaryMonth,
        days_present: input.daysPresent,
        base_salary_paise: baseSalary,
        bonus_paise: input.bonusPaise,
        deductions_paise: input.deductionsPaise,
        net_payable_paise: netPayable,
        status: 'approved',
      },
      { onConflict: 'staff_profile_id,salary_month' }
    )
    .select('id')
    .single();

  if (recErr || !record) {
    throw new Error(`Failed to generate salary record: ${recErr?.message ?? 'Unknown error'}`);
  }

  return { salaryRecordId: record.id as UUID, netPayablePaise: netPayable };
}

// ----------------------------------------------------------------------------
// Customer CRM, Loyalty Rewards, Coupons & Referrals
// ----------------------------------------------------------------------------
export async function createOrUpdateCustomer(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateCustomerInput
): Promise<{ customerId: UUID; referralCode: string }> {
  const input = createCustomerSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertPermission(ctx, 'crm:manage');

  let referredById: UUID | null = null;
  if (input.referredByCode && input.referredByCode.trim().length > 0) {
    const { data: referrer } = await supabase
      .from('customers')
      .select('id')
      .eq('tenant_id', ctx.tenantId)
      .eq('referral_code', input.referredByCode.trim().toUpperCase())
      .maybeSingle();

    if (referrer) {
      referredById = referrer.id as UUID;
    }
  }

  const generatedReferralCode = randomBytes(4).toString('hex').toUpperCase();

  const { data: customer, error } = await supabase
    .from('customers')
    .upsert(
      {
        tenant_id: ctx.tenantId,
        full_name: input.fullName,
        phone: input.phone,
        email: input.email || null,
        birth_date: input.birthDate || null,
        referral_code: generatedReferralCode,
        referred_by_customer_id: referredById,
      },
      { onConflict: 'tenant_id,phone' }
    )
    .select('id, referral_code')
    .single();

  if (error || !customer) {
    throw new Error(`Failed to save customer profile: ${error?.message ?? 'Unknown error'}`);
  }

  await supabase.from('loyalty_accounts').upsert(
    {
      tenant_id: ctx.tenantId,
      customer_id: customer.id,
    },
    { onConflict: 'customer_id' }
  );

  return {
    customerId: customer.id as UUID,
    referralCode: customer.referral_code as string,
  };
}

export async function createLoyaltyReward(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateLoyaltyRewardInput
): Promise<{ rewardId: UUID }> {
  const input = createLoyaltyRewardSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertPermission(ctx, 'crm:manage');

  const { data, error } = await supabase
    .from('loyalty_rewards')
    .insert({
      tenant_id: ctx.tenantId,
      name: input.name,
      description: input.description ?? null,
      points_required: input.pointsRequired,
      discount_paise: input.discountPaise,
      discount_bps: input.discountBps,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create loyalty reward: ${error?.message ?? 'Unknown error'}`);
  }

  return { rewardId: data.id as UUID };
}

export async function createPromoCoupon(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateCouponInput
): Promise<{ couponId: UUID }> {
  const input = createCouponSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertPermission(ctx, 'crm:manage');

  const { data, error } = await supabase
    .from('coupons')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId ?? null,
      code: input.code,
      description: input.description ?? null,
      discount_paise: input.discountPaise,
      discount_bps: input.discountBps,
      min_order_paise: input.minOrderPaise,
      is_birthday_only: input.isBirthdayOnly,
      valid_until: input.validUntil || null,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create coupon: ${error?.message ?? 'Unknown error'}`);
  }

  return { couponId: data.id as UUID };
}