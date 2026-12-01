import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import type { TenantContext, UUID } from '@restaurant-os/types';
import {
  assignStaffMembershipSchema,
  createBranchSchema,
  tenantOnboardingSchema,
  type AssignStaffMembershipInput,
  type CreateBranchInput,
  type TenantOnboardingInput,
} from '@restaurant-os/validation';

export interface BootstrapTenantResult {
  tenant_id: UUID;
  branch_id: UUID;
  membership_id: UUID;
  owner_role_id: UUID;
}

export async function onboardRestaurantTenant(
  supabase: SupabaseClient,
  ownerUserId: UUID,
  rawInput: TenantOnboardingInput
): Promise<BootstrapTenantResult> {
  const input = tenantOnboardingSchema.parse(rawInput);

  const { data, error } = await supabase.rpc('bootstrap_restaurant_tenant', {
    p_owner_user_id: ownerUserId,
    p_owner_email: input.ownerEmail,
    p_owner_full_name: input.ownerFullName,
    p_owner_phone: input.ownerPhone,
    p_restaurant_name: input.restaurantName,
    p_slug: input.slug,
    p_gstin: input.gstin ?? '',
    p_plan_code: input.planCode,
    p_is_single_tenant_mode: input.isSingleTenantMode,
    p_branch_name: input.primaryBranch.name,
    p_branch_code: input.primaryBranch.code,
    p_address_line1: input.primaryBranch.addressLine1,
    p_city: input.primaryBranch.city,
    p_state: input.primaryBranch.state,
    p_postal_code: input.primaryBranch.postalCode,
  });

  if (error) {
    throw new Error(`Failed to bootstrap restaurant tenant: ${error.message}`);
  }

  return data as BootstrapTenantResult;
}

export async function createRestaurantBranch(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateBranchInput
): Promise<{ branchId: UUID }> {
  const input = createBranchSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'branches:manage');

  const { data: branch, error: branchError } = await supabase
    .from('branches')
    .insert({
      tenant_id: ctx.tenantId,
      code: input.code,
      name: input.name,
      address_line1: input.addressLine1,
      address_line2: input.addressLine2 ?? null,
      city: input.city,
      state: input.state,
      postal_code: input.postalCode,
      phone: input.phone ?? null,
      email: input.email || null,
      gstin_override: input.gstinOverride || null,
    })
    .select('id')
    .single();

  if (branchError || !branch) {
    throw new Error(`Failed to create branch: ${branchError?.message ?? 'Unknown error'}`);
  }

  // Initialize default operational settings and 5 kitchen stations for the new branch
  await supabase.from('restaurant_settings').insert({
    tenant_id: ctx.tenantId,
    branch_id: branch.id,
  });

  await supabase.from('kitchen_stations').insert([
    { tenant_id: ctx.tenantId, branch_id: branch.id, station_type: 'hot_kitchen', display_name: 'Hot Kitchen' },
    { tenant_id: ctx.tenantId, branch_id: branch.id, station_type: 'chinese', display_name: 'Wok & Chinese' },
    { tenant_id: ctx.tenantId, branch_id: branch.id, station_type: 'tandoor', display_name: 'Tandoor & Grill' },
    { tenant_id: ctx.tenantId, branch_id: branch.id, station_type: 'beverage', display_name: 'Beverage & Barista' },
    { tenant_id: ctx.tenantId, branch_id: branch.id, station_type: 'dessert', display_name: 'Patisserie & Dessert' },
  ]);

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    branch_id: branch.id,
    actor_user_id: ctx.userId,
    action: 'branch.created',
    resource_type: 'branch',
    resource_id: branch.id,
    after_state: { code: input.code, name: input.name, city: input.city },
  });

  return { branchId: branch.id as UUID };
}

export async function assignStaffMember(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: AssignStaffMembershipInput
): Promise<{ membershipId: UUID; staffProfileId: UUID }> {
  const input = assignStaffMembershipSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'staff:manage');
  assertBranchAccess(ctx, input.primaryBranchId);

  const { data: membership, error: memError } = await supabase
    .from('memberships')
    .upsert(
      {
        tenant_id: ctx.tenantId,
        user_id: input.userId,
        role_id: input.roleId,
        all_branches: input.allBranches,
        allowed_branch_ids: input.allBranches
          ? []
          : Array.from(new Set([input.primaryBranchId, ...input.allowedBranchIds])),
        allowed_station_types: input.allowedStationTypes,
        status: 'active',
      },
      { onConflict: 'tenant_id,user_id' }
    )
    .select('id')
    .single();

  if (memError || !membership) {
    throw new Error(`Failed to assign staff membership: ${memError?.message ?? 'Unknown error'}`);
  }

  const { data: staffProfile, error: staffError } = await supabase
    .from('staff_profiles')
    .upsert(
      {
        tenant_id: ctx.tenantId,
        membership_id: membership.id,
        primary_branch_id: input.primaryBranchId,
        employee_code: input.employeeCode.toUpperCase(),
        designation: input.designation,
        monthly_salary_paise: input.monthlySalaryPaise,
      },
      { onConflict: 'membership_id' }
    )
    .select('id')
    .single();

  if (staffError || !staffProfile) {
    throw new Error(`Failed to create staff profile: ${staffError?.message ?? 'Unknown error'}`);
  }

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    branch_id: input.primaryBranchId,
    actor_user_id: ctx.userId,
    action: 'staff.assigned',
    resource_type: 'membership',
    resource_id: membership.id,
    after_state: {
      employee_code: input.employeeCode,
      role_id: input.roleId,
      stations: input.allowedStationTypes,
    },
  });

  return {
    membershipId: membership.id as UUID,
    staffProfileId: staffProfile.id as UUID,
  };
}