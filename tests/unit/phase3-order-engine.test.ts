import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotalsPaise,
  groupItemsByKitchenStation,
  pickLocalizedText,
} from '../../packages/order-engine/src';
import { toPaise } from '../../packages/types/src';
import { submitQrOrderSchema } from '../../packages/validation/src';

describe('Server-Side Paise Pricing & Tax Calculation', () => {
  it('computes exact integer paise totals with variants, modifiers, service charge, and GST', () => {
    const result = calculateOrderTotalsPaise(
      [
        {
          menuItemId: '11111111-1111-1111-1111-111111111111',
          itemName: 'Paneer Tikka Platter',
          kitchenStation: 'tandoor',
          quantity: 2,
          unitPricePaise: toPaise(35000), // ₹350.00
          modifiersTotalPaise: toPaise(5000), // ₹50.00 add-on
          taxRateBps: 500, // 5% GST
        },
        {
          menuItemId: '22222222-2222-2222-2222-222222222222',
          itemName: 'Masala Kulhad Chai',
          kitchenStation: 'beverage',
          quantity: 2,
          unitPricePaise: toPaise(8000), // ₹80.00
          modifiersTotalPaise: toPaise(0),
          taxRateBps: 500, // 5% GST
        },
      ],
      500 // 5% Service Charge
    );

    // Line 1: (35000 + 5000) * 2 = 80000 paise; 5% tax = 4000 paise
    // Line 2: 8000 * 2 = 16000 paise; 5% tax = 800 paise
    // Subtotal = 96000 paise (₹960.00)
    // Service charge (5%) = 4800 paise (₹48.00)
    // Tax total = 4800 paise (₹48.00)
    // Grand Total = 105600 paise (₹1,056.00)
    expect(result.subtotalPaise).toBe(96000);
    expect(result.serviceChargePaise).toBe(4800);
    expect(result.taxTotalPaise).toBe(4800);
    expect(result.grandTotalPaise).toBe(105600);
  });
});

describe('Kitchen Station Ticket Grouping', () => {
  it('partitions multi-dish orders into isolated kitchen station tickets', () => {
    const grouped = groupItemsByKitchenStation([
      { id: '1', kitchenStation: 'tandoor' as const, name: 'Garlic Naan' },
      { id: '2', kitchenStation: 'tandoor' as const, name: 'Tandoori Chicken' },
      { id: '3', kitchenStation: 'chinese' as const, name: 'Chilli Paneer' },
      { id: '4', kitchenStation: 'beverage' as const, name: 'Virgin Mojito' },
    ]);

    expect(grouped.size).toBe(3);
    expect(grouped.get('tandoor')).toHaveLength(2);
    expect(grouped.get('chinese')).toHaveLength(1);
    expect(grouped.get('beverage')).toHaveLength(1);
  });
});

describe('Multilingual Menu Resolution & Idempotency Schema', () => {
  it('resolves English, Bengali, and Hindi strings with graceful fallback', () => {
    const dish = {
      nameEn: 'Butter Chicken',
      nameBn: 'বাটার চিকেন',
      nameHi: 'बटर चिकन',
    };
    expect(pickLocalizedText(dish, 'en')).toBe('Butter Chicken');
    expect(pickLocalizedText(dish, 'bn')).toBe('বাটার চিকেন');
    expect(pickLocalizedText(dish, 'hi')).toBe('बटर चिकन');
    expect(pickLocalizedText({ nameEn: 'Tiramisu', nameBn: null, nameHi: null }, 'bn')).toBe(
      'Tiramisu'
    );
  });

  it('requires a non-empty idempotencyKey and at least 1 valid item', () => {
    expect(() =>
      submitQrOrderSchema.parse({
        qrToken: 'v1.11111111-1111-1111-1111-111111111111.nonce123456.signature123456',
        idempotencyKey: '',
        items: [],
      })
    ).toThrow();
  });
});