import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  KitchenStationType,
  PermissionCode,
  TenantContext,
  TenantStatus,
  UUID,
} from '@restaurant-os/types';
import { AuthorizationError } from './rbac';

interface MembershipRow {
  id: UUID;
  tenant_id: UUID;
  all_branches: boolean;
  allowed_branch_ids: UUID[];
  allowed_station_types: KitchenStationType[];
  status: string;
  tenants: {
    slug: string;
    name: string;
    status: TenantStatus;
  };
  roles: {
    code: string;
    role_permissions: Array<{
      permissions: {
        code: PermissionCode;
      };
    }>;
  };
}

export async function resolveTenantContext(
  supabase: SupabaseClient,
  requestedTenantId?: UUID
): Promise<TenantContext> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    throw new AuthorizationError('Authentication required.', 401);
  }

  const { data: platformAdmin } = await supabase
    .from('platform_admins')
    .select('user_id, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .maybeSingle();

  const isPlatformAdmin = Boolean(platformAdmin);

  let membershipQuery = supabase
    .from('memberships')
    .select(
      `
      id,
      tenant_id,
      all_branches,
      allowed_branch_ids,
      allowed_station_types,
      status,
      tenants!inner(slug, name, status),
      roles!inner(
        code,
        role_permissions(
          permissions(code)
        )
      )
    `
    )
    .eq('user_id', user.id)
    .eq('status', 'active');

  if (requestedTenantId) {
    membershipQuery = membershipQuery.eq('tenant_id', requestedTenantId);
  }

  const { data: memberships, error: memberError } = await membershipQuery.limit(1);

  if (memberError) {
    throw new AuthorizationError(`Failed to resolve tenant membership: ${memberError.message}`, 403);
  }

  const membership = (memberships?.[0] as unknown as MembershipRow | undefined);

  if (!membership) {
    throw new AuthorizationError('No active restaurant tenant membership found for user.', 403);
  }

  const permissions = membership.roles.role_permissions.map((rp) => rp.permissions.code);

  return {
    userId: user.id,
    email: user.email,
    tenantId: membership.tenant_id,
    tenantSlug: membership.tenants.slug,
    tenantName: membership.tenants.name,
    tenantStatus: membership.tenants.status,
    membershipId: membership.id,
    roleCode: membership.roles.code,
    allBranches: membership.all_branches,
    allowedBranchIds: membership.allowed_branch_ids,
    allowedStationTypes: membership.allowed_station_types,
    permissions,
    isPlatformAdmin,
  };
}