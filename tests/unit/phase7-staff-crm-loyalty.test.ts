import { describe, expect, it } from 'vitest';
import {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsReversal,
  calculateNetSalaryPaise,
  classifyCustomerSegment,
  computeLoyaltyTier,
} from '../../packages/business-logic/src';
import { toPaise } from '../../packages/types/src';

describe('Customer Loyalty Points, Refund Clawback & Tier Engine', () => {
  it('credits 1 loyalty point per ₹10 (1000 paise) spent', () => {
    expect(calculateLoyaltyPointsEarned(toPaise(950))).toBe(0);
    expect(calculateLoyaltyPointsEarned(toPaise(125000))).toBe(125); // ₹1,250 -> 125 pts
  });

  it('reverses loyalty points proportionally on refunds without going negative', () => {
    // Refund of ₹500 (50,000 paise) claws back 50 points
    expect(calculateLoyaltyPointsReversal(toPaise(50000), 125)).toBe(50);
    // Clamps at available balance if guest already redeemed points
    expect(calculateLoyaltyPointsReversal(toPaise(50000), 20)).toBe(20);
  });

  it('promotes guests across bronze, silver, gold, and platinum tiers', () => {
    expect(computeLoyaltyTier(120)).toBe('bronze');
    expect(computeLoyaltyTier(500)).toBe('silver');
    expect(computeLoyaltyTier(2200)).toBe('gold');
    expect(computeLoyaltyTier(5500)).toBe('platinum');
  });

  it('segments customers accurately into new, regular, vip, and at_risk', () => {
    expect(
      classifyCustomerSegment({ totalOrdersCount: 1, lifetimeSpendPaise: toPaise(80000) })
    ).toBe('new');
    expect(
      classifyCustomerSegment({ totalOrdersCount: 3, lifetimeSpendPaise: toPaise(250000) })
    ).toBe('regular');
    expect(
      classifyCustomerSegment({ totalOrdersCount: 12, lifetimeSpendPaise: toPaise(1800000) })
    ).toBe('vip');
    expect(
      classifyCustomerSegment({
        totalOrdersCount: 4,
        lifetimeSpendPaise: toPaise(400000),
        daysSinceLastOrder: 75,
      })
    ).toBe('at_risk');
  });
});

describe('Staff Pro-Rata Monthly Payroll Calculation', () => {
  it('computes integer paise net payable salary with attendance days, bonuses, and deductions', () => {
    const net = calculateNetSalaryPaise({
      monthlySalaryPaise: toPaise(2600000), // ₹26,000/month
      daysPresent: 24, // 24 / 26 days -> ₹24,000
      bonusPaise: toPaise(150000), // +₹1,500
      deductionsPaise: toPaise(50000), // -₹500
    });

    expect(net).toBe(2500000); // ₹25,000.00
  });
});