import { describe, expect, it } from 'vitest';
import { formatINR, rupeesToPaise, toPaise } from '../../packages/types/src';
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
  assertStationAccess,
  assertTenantActive,
} from '../../packages/auth/src';
import type { TenantContext } from '../../packages/types/src';

const baseContext: TenantContext = {
  userId: '11111111-1111-1111-1111-111111111111',
  email: 'chef.tandoor@luxedine.in',
  tenantId: '22222222-2222-2222-2222-222222222222',
  tenantSlug: 'luxe-dine',
  tenantName: 'Luxe Dine Hospitality',
  tenantStatus: 'active',
  membershipId: '33333333-3333-3333-3333-333333333333',
  roleCode: 'kitchen_chef',
  allBranches: false,
  allowedBranchIds: ['44444444-4444-4444-4444-444444444444'],
  allowedStationTypes: ['tandoor'],
  permissions: ['kitchen:operate', 'orders:read'],
  isPlatformAdmin: false,
};

describe('Monetary Paise Precision', () => {
  it('converts rupees to exact integer paise without floating-point drift', () => {
    const itemPrice = rupeesToPaise(19.99);
    const total = toPaise(itemPrice * 3);
    expect(total).toBe(5997);
    expect(formatINR(total)).toContain('59.97');
  });

  it('rejects non-integer paise inputs', () => {
    expect(() => toPaise(10.5)).toThrowError(/integer in paise/i);
  });
});

describe('RBAC, Branch Isolation & Station Restrictions', () => {
  it('blocks suspended tenants from performing operations', () => {
    const suspended: TenantContext = { ...baseContext, tenantStatus: 'suspended' };
    expect(() => assertTenantActive(suspended)).toThrow(AuthorizationError);
  });

  it('enforces branch-level access restrictions', () => {
    expect(() =>
      assertBranchAccess(baseContext, '44444444-4444-4444-4444-444444444444')
    ).not.toThrow();

    expect(() =>
      assertBranchAccess(baseContext, '99999999-9999-9999-9999-999999999999')
    ).toThrow(AuthorizationError);
  });

  it('restricts kitchen staff strictly to assigned stations', () => {
    expect(() => assertStationAccess(baseContext, 'tandoor')).not.toThrow();
    expect(() => assertStationAccess(baseContext, 'dessert')).toThrow(AuthorizationError);
  });

  it('prevents unauthorized billing or refund escalation', () => {
    expect(() => assertPermission(baseContext, 'billing:refund')).toThrow(AuthorizationError);
    expect(() => assertPermission(baseContext, 'kitchen:operate')).not.toThrow();
  });
});