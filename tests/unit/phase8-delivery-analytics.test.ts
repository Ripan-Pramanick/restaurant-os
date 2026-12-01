import { describe, expect, it } from 'vitest';
import {
  calculateBranchProfitAndLossPaise,
  summarizeDeliveryOperations,
} from '../../packages/business-logic/src';
import { toPaise } from '../../packages/types/src';

describe('Financial Profit & Loss Statement Calculation', () => {
  it('computes net revenue, operating profit, and net margin percentage in exact integer paise', () => {
    const pnl = calculateBranchProfitAndLossPaise({
      grossSalesPaise: toPaise(5000000), // ₹50,000.00
      discountsPaise: toPaise(250000), // ₹2,500.00
      taxesCollectedPaise: toPaise(237500), // ₹2,375.00
      refundsPaise: toPaise(150000), // ₹1,500.00
      operatingExpensesPaise: toPaise(1840000), // ₹18,400.00
    });

    // Net revenue ex-tax = 50,000 - 2,500 - 1,500 = 46,000 (4,600,000 paise)
    // Net operating profit = 46,000 - 18,400 = 27,600 (2,760,000 paise)
    // Net margin = 27,600 / 46,000 = 60.0%
    expect(pnl.netRevenueExTaxPaise).toBe(4600000);
    expect(pnl.estimatedNetProfitPaise).toBe(2760000);
    expect(pnl.netMarginPercent).toBe(60);
  });
});

describe('Delivery Operations & Cash-on-Delivery (COD) Metrics', () => {
  it('aggregates active dispatches, completed deliveries, and pending COD variance', () => {
    const metrics = summarizeDeliveryOperations([
      {
        status: 'delivered',
        deliveryFeePaise: toPaise(5000),
        isCod: true,
        orderTotalPaise: toPaise(85000),
        codCollectedPaise: toPaise(85000),
      },
      {
        status: 'out_for_delivery',
        deliveryFeePaise: toPaise(4000),
        isCod: true,
        orderTotalPaise: toPaise(62000),
        codCollectedPaise: toPaise(0),
      },
      {
        status: 'cancelled',
        deliveryFeePaise: toPaise(5000),
        isCod: false,
        orderTotalPaise: toPaise(40000),
        codCollectedPaise: toPaise(0),
      },
    ]);

    expect(metrics.totalDeliveries).toBe(2);
    expect(metrics.deliveredCount).toBe(1);
    expect(metrics.activeInTransitCount).toBe(1);
    expect(metrics.totalCodExpectedPaise).toBe(147000);
    expect(metrics.totalCodCollectedPaise).toBe(85000);
    expect(metrics.pendingCodVariancePaise).toBe(62000);
  });
});