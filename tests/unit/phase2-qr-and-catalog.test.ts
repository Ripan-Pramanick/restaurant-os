import { describe, expect, it } from 'vitest';
import {
  generateTableQrToken,
  hashQrToken,
  renderTableQrSvg,
  verifyTableQrToken,
} from '../../packages/business-logic/src/qr-crypto';
import { createMenuItemSchema } from '../../packages/validation/src';

const TEST_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const TABLE_ID = '55555555-5555-5555-5555-555555555555';

describe('Cryptographic Table QR Token Security', () => {
  it('generates and verifies HMAC-SHA256 signed QR tokens', () => {
    const generated = generateTableQrToken(TABLE_ID, TEST_SECRET);
    expect(generated.rawToken.startsWith(`v1.${TABLE_ID}.`)).toBe(true);
    expect(generated.tokenHash).toBe(hashQrToken(generated.rawToken));

    const verified = verifyTableQrToken(generated.rawToken, TEST_SECRET);
    expect(verified).not.toBeNull();
    expect(verified?.tableId).toBe(TABLE_ID);
  });

  it('rejects tampered table IDs or forged signatures', () => {
    const generated = generateTableQrToken(TABLE_ID, TEST_SECRET);
    const tamperedTableToken = generated.rawToken.replace(
      TABLE_ID,
      '99999999-9999-9999-9999-999999999999'
    );
    expect(verifyTableQrToken(tamperedTableToken, TEST_SECRET)).toBeNull();
    expect(verifyTableQrToken(`${generated.rawToken}x`, TEST_SECRET)).toBeNull();
  });

  it('produces unique hashes upon QR rotation so old cards immediately fail DB lookup', () => {
    const first = generateTableQrToken(TABLE_ID, TEST_SECRET);
    const second = generateTableQrToken(TABLE_ID, TEST_SECRET);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it('renders crisp SVG QR vector markup for table tent printing', async () => {
    const svg = await renderTableQrSvg('https://example.com/t/v1.test');
    expect(svg).toContain('<svg');
    expect(svg).toContain('#111111');
  });
});

describe('Menu Catalog Validation', () => {
  it('validates multilingual dishes with variants and modifiers in integer paise', () => {
    const parsed = createMenuItemSchema.parse({
      tenantId: '11111111-1111-1111-1111-111111111111',
      categoryId: '22222222-2222-2222-2222-222222222222',
      nameEn: 'Murgh Malai Kebab',
      nameBn: 'মুর্গ মালাই কাবাব',
      nameHi: 'मुर्ग मलाई कबाब',
      dietaryType: 'non_veg',
      basePricePaise: 42500,
      kitchenStation: 'tandoor',
      variants: [
        { nameEn: 'Half (4 pcs)', pricePaise: 24500, isDefault: false },
        { nameEn: 'Full (8 pcs)', pricePaise: 42500, isDefault: true },
      ],
      modifierGroups: [
        {
          nameEn: 'Accompaniments',
          isRequired: false,
          maxSelections: 2,
          options: [{ nameEn: 'Extra Mint Chutney', priceDeltaPaise: 2500 }],
        },
      ],
    });

    expect(parsed.basePricePaise).toBe(42500);
    expect(parsed.variants).toHaveLength(2);
  });
});