import { describe, expect, it } from 'vitest';
import {
  buildOrderConsumptionIdempotencyKey,
  calculateRecipeConsumptionBaseQty,
  calculateStockValuationPaise,
  calculateWeightedAverageCostPaise,
  purchaseQtyToBaseQty,
} from '../../packages/inventory-engine/src';
import { toPaise } from '../../packages/types/src';

describe('Inventory Unit Conversions, Weighted Average Cost & Recipe Explosion', () => {
  it('converts purchase units (kg/L) into canonical base units (g/ml)', () => {
    expect(purchaseQtyToBaseQty(2.5, 1000)).toBe(2500);
    expect(purchaseQtyToBaseQty(0.75, 1000)).toBe(750);
  });

  it('recalculates integer paise weighted average cost accurately on Goods Receipt', () => {
    // Existing: 1000g @ 40 paise/g (₹400/kg)
    // Received: 1000g @ 50 paise/g (₹500/kg)
    // New Weighted Average Cost: 45 paise/g
    const newCost = calculateWeightedAverageCostPaise({
      existingBaseQty: 1000,
      existingUnitCostPaise: toPaise(40),
      receivedBaseQty: 1000,
      receivedUnitCostPaise: toPaise(50),
    });

    expect(newCost).toBe(45);
    expect(calculateStockValuationPaise(2000, newCost)).toBe(90000); // ₹900.00
  });

  it('explodes sold dishes into base ingredient consumption including yield and wastage factor', () => {
    // Recipe yields 2 portions using 400g chicken with 10% (1000 bps) trim wastage
    // Sold 3 portions -> (400 / 2) * 3 * 1.10 = 660g
    const consumed = calculateRecipeConsumptionBaseQty({
      quantityBaseRequired: 400,
      yieldPortions: 2,
      soldQuantity: 3,
      wastageFactorBps: 1000,
    });

    expect(consumed).toBe(660);
  });

  it('generates deterministic idempotency keys to guarantee zero double stock deduction', () => {
    const key1 = buildOrderConsumptionIdempotencyKey('ord-1', 'item-1', 'ing-1');
    const key2 = buildOrderConsumptionIdempotencyKey('ord-1', 'item-1', 'ing-1');
    const keyOther = buildOrderConsumptionIdempotencyKey('ord-1', 'item-2', 'ing-1');

    expect(key1).toBe(key2);
    expect(key1).not.toBe(keyOther);
  });
});