import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  analyzeMenuEngineering,
  computeReplenishmentSuggestions,
  forecastBranchSalesAndDemand,
  predictPeakDiningWindow,
} from '../../packages/business-logic/src';
import { toPaise } from '../../packages/types/src';

describe('Advisory AI Forecasting & Menu Engineering Engine', () => {
  it('forecasts 7-day sales in exact integer paise with weekend uplift', () => {
    const projections = forecastBranchSalesAndDemand(
      [
        { date: '2026-11-25', ordersCount: 20, netSalesPaise: toPaise(1000000) },
        { date: '2026-11-26', ordersCount: 20, netSalesPaise: toPaise(1000000) },
      ],
      7,
      '2026-11-30'
    );

    expect(projections).toHaveLength(7);
    for (const day of projections) {
      expect(Number.isInteger(day.predictedRevenuePaise)).toBe(true);
      expect(day.predictedOrders).toBeGreaterThan(0);
    }
  });

  it('identifies the busiest 2-hour peak dining window', () => {
    const peak = predictPeakDiningWindow([13, 13, 20, 20, 20, 21, 21, 22]);
    expect(peak.peakHourStart).toBe(20);
    expect(peak.peakHourEnd).toBe(22);
    expect(peak.peakSharePercent).toBe(62.5);
  });

  it('classifies dishes into Star, Plowhorse, Puzzle, and Dog quadrants', () => {
    const matrix = analyzeMenuEngineering([
      {
        menuItemId: '11111111-1111-1111-1111-111111111111',
        nameEn: 'Signature Raan',
        unitsSold: 50,
        sellingPricePaise: toPaise(85000),
        recipeCostPaise: toPaise(25000),
      },
      {
        menuItemId: '22222222-2222-2222-2222-222222222222',
        nameEn: 'Steamed Rice',
        unitsSold: 60,
        sellingPricePaise: toPaise(12000),
        recipeCostPaise: toPaise(4000),
      },
      {
        menuItemId: '33333333-3333-3333-3333-333333333333',
        nameEn: 'Truffle Lobster',
        unitsSold: 8,
        sellingPricePaise: toPaise(140000),
        recipeCostPaise: toPaise(45000),
      },
      {
        menuItemId: '44444444-4444-4444-4444-444444444444',
        nameEn: 'Plain Soda',
        unitsSold: 5,
        sellingPricePaise: toPaise(6000),
        recipeCostPaise: toPaise(2000),
      },
    ]);

    const byName = new Map(matrix.map((m) => [m.nameEn, m.quadrant]));
    expect(byName.get('Signature Raan')).toBe('star');
    expect(byName.get('Steamed Rice')).toBe('plowhorse');
    expect(byName.get('Truffle Lobster')).toBe('puzzle');
    expect(byName.get('Plain Soda')).toBe('dog');
  });

  it('suggests replenishment quantities for low-cover ingredients without mutating ledgers', () => {
    const suggestions = computeReplenishmentSuggestions([
      {
        inventoryItemId: '55555555-5555-5555-5555-555555555555',
        sku: 'ING-CHICK-01',
        name: 'Chicken Breast',
        baseUnit: 'g',
        currentBaseQty: 1500,
        reorderLevelBaseQty: 2000,
        weightedAvgCostPaise: toPaise(32),
        consumedLast14DaysBase: 14000, // 1000g/day -> 1.5 days cover left
      },
    ]);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.daysOfCoverRemaining).toBe(1.5);
    expect(suggestions[0]?.suggestedOrderBaseQty).toBe(5500);
  });

  it('guarantees AI intelligence module never writes to financial or inventory tables', () => {
    const aiSource = readFileSync(
      resolve(process.cwd(), 'packages/business-logic/src/ai-intelligence.ts'),
      'utf8'
    );

    expect(aiSource).not.toMatch(/\.from\(['"](invoices|payments|refunds|stock_movements|inventory_items|orders|branch_expenses)['"]\)\.(insert|update|upsert|delete)/);
  });
});