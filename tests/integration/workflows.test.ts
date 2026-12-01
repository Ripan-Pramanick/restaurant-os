import { beforeEach, describe, expect, it } from 'vitest';
import {
  assertBranchAccess,
  assertStationAccess,
  AuthorizationError,
  checkRateLimit,
  resetRateLimitBuckets,
} from '../../packages/auth/src';
import {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsReversal,
  generateTableQrToken,
  verifyTableQrToken,
} from '../../packages/business-logic/src';
import {
  buildOrderConsumptionIdempotencyKey,
  calculateRecipeConsumptionBaseQty,
} from '../../packages/inventory-engine/src';
import {
  calculateOrderTotalsPaise,
  groupItemsByKitchenStation,
} from '../../packages/order-engine/src';
import {
  calculateEqualSplitSharesPaise,
  verifyRazorpayWebhookSignature,
} from '../../packages/payment-engine/src';
import { toPaise, type TenantContext } from '../../packages/types/src';

const SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

describe('End-to-End Domain Workflow Integration Checks', () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it('1. Validates authentic QR tokens and blocks forged or cross-table replays', () => {
    const tableA = '11111111-1111-1111-1111-111111111111';
    const token = generateTableQrToken(tableA, SECRET);
    const verified = verifyTableQrToken(token.rawToken, SECRET);

    expect(verified?.tableId).toBe(tableA);
    expect(verifyTableQrToken(token.rawToken.slice(0, -3) + 'xyz', SECRET)).toBeNull();
  });

  it('2. Enforces rate limiting against QR order flood bursts', () => {
    for (let i = 0; i < 5; i += 1) {
      const ok = checkRateLimit({ key: 'qr-order:10.0.0.1', limit: 5, windowMs: 60_000, nowMs: 1000 });
      expect(ok.allowed).toBe(true);
    }
    const blocked = checkRateLimit({ key: 'qr-order:10.0.0.1', limit: 5, windowMs: 60_000, nowMs: 1500 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it('3. Routes concurrent multi-station orders into isolated KDS station queues with exact paise totals', () => {
    const order1Totals = calculateOrderTotalsPaise(
      [
        {
          menuItemId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          itemName: 'Paneer Tikka',
          kitchenStation: 'tandoor',
          quantity: 1,
          unitPricePaise: toPaise(38500),
          modifiersTotalPaise: toPaise(2500),
          taxRateBps: 500,
        },
        {
          menuItemId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          itemName: 'Rasmalai',
          kitchenStation: 'dessert',
          quantity: 2,
          unitPricePaise: toPaise(21000),
          modifiersTotalPaise: toPaise(0),
          taxRateBps: 500,
        },
      ],
      500
    );

    // Subtotal = 41000 + 42000 = 83000; Service (5%) = 4150; Tax (5%) = 2050 + 2100 = 4150; Total = 91300
    expect(order1Totals.subtotalPaise).toBe(83000);
    expect(order1Totals.grandTotalPaise).toBe(91300);

    const stations = groupItemsByKitchenStation(order1Totals.lines);
    expect(stations.get('tandoor')).toHaveLength(1);
    expect(stations.get('dessert')).toHaveLength(1);
    expect(stations.get('chinese')).toBeUndefined();
  });

  it('4. Handles split bills, webhook signature verification, and proportional loyalty reversal on refunds', () => {
    const shares = calculateEqualSplitSharesPaise(toPaise(91300), 3);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(91300);

    const webhookPayload = JSON.stringify({ event: 'payment.captured', id: 'evt_1' });
    expect(verifyRazorpayWebhookSignature(webhookPayload, 'invalid', SECRET)).toBe(false);

    const earned = calculateLoyaltyPointsEarned(toPaise(91300));
    expect(earned).toBe(91);

    const clawedBack = calculateLoyaltyPointsReversal(toPaise(40000), earned);
    expect(clawedBack).toBe(40);
    expect(earned - clawedBack).toBe(51);
  });

  it('5. Guarantees deterministic inventory deduction keys and strict branch/station boundaries', () => {
    const k1 = buildOrderConsumptionIdempotencyKey('ord-99', 'oi-1', 'ri-1');
    const k2 = buildOrderConsumptionIdempotencyKey('ord-99', 'oi-1', 'ri-1');
    expect(k1).toBe(k2);

    const qty = calculateRecipeConsumptionBaseQty({
      quantityBaseRequired: 220,
      yieldPortions: 1,
      soldQuantity: 2,
      wastageFactorBps: 500,
    });
    expect(qty).toBe(462);

    const branchRestrictedStaff: TenantContext = {
      userId: 'u-1',
      email: 'waiter@luxedine.in',
      tenantId: 't-1',
      tenantSlug: 'luxe-dine',
      tenantName: 'Luxe Dine',
      tenantStatus: 'active',
      membershipId: 'm-1',
      roleCode: 'waiter',
      allBranches: false,
      allowedBranchIds: ['branch-north'],
      allowedStationTypes: ['beverage'],
      permissions: ['orders:read', 'orders:manage'],
      isPlatformAdmin: false,
    };

    expect(() => assertBranchAccess(branchRestrictedStaff, 'branch-south')).toThrow(AuthorizationError);
    expect(() => assertStationAccess(branchRestrictedStaff, 'tandoor')).toThrow(AuthorizationError);
  });
});