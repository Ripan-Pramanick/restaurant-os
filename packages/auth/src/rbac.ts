import type {
  KitchenStationType,
  PermissionCode,
  TenantContext,
  UUID,
} from '@restaurant-os/types';

export class AuthorizationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: 401 | 403 = 403) {
    super(message);
    this.name = 'AuthorizationError';
    this.statusCode = statusCode;
  }
}

export function assertTenantActive(ctx: TenantContext): void {
  if (ctx.isPlatformAdmin) return;
  if (ctx.tenantStatus === 'suspended' || ctx.tenantStatus === 'cancelled') {
    throw new AuthorizationError(
      `Tenant "${ctx.tenantName}" is currently ${ctx.tenantStatus}. Access restricted.`,
      403
    );
  }
}

export function assertPermission(ctx: TenantContext, required: PermissionCode): void {
  assertTenantActive(ctx);
  if (ctx.isPlatformAdmin) return;
  if (!ctx.permissions.includes(required)) {
    throw new AuthorizationError(`Missing required permission: ${required}`, 403);
  }
}

export function assertBranchAccess(ctx: TenantContext, branchId: UUID): void {
  assertTenantActive(ctx);
  if (ctx.isPlatformAdmin || ctx.allBranches) return;
  if (!ctx.allowedBranchIds.includes(branchId)) {
    throw new AuthorizationError(`Access denied for branch: ${branchId}`, 403);
  }
}

export function assertStationAccess(ctx: TenantContext, station: KitchenStationType): void {
  assertTenantActive(ctx);
  if (ctx.isPlatformAdmin || ctx.permissions.includes('kitchen:manage_all')) return;
  if (!ctx.allowedStationTypes.includes(station)) {
    throw new AuthorizationError(`Chef is not assigned to kitchen station: ${station}`, 403);
  }
}