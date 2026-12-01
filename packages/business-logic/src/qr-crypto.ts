import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import QRCode from 'qrcode';
import type { UUID } from '@restaurant-os/types';

export interface SignedQrPayload {
  version: 'v1';
  tableId: UUID;
  nonce: string;
}

export interface GeneratedQrToken {
  rawToken: string;
  tokenHash: string;
  tokenHint: string;
}

function resolveHmacSecret(explicitSecret?: string | undefined): string {
  const secret = explicitSecret ?? process.env.QR_TOKEN_HMAC_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      'QR_TOKEN_HMAC_SECRET must be configured and at least 32 characters long.'
    );
  }
  return secret;
}

/**
 * Generates a tamper-evident table QR token (`v1.<tableId>.<nonce>.<hmac>`).
 * Only `tokenHash` (SHA-256) is stored in `public.table_qr_codes`, so a database
 * read cannot forge printable QR URLs.
 */
export function generateTableQrToken(
  tableId: UUID,
  explicitSecret?: string | undefined
): GeneratedQrToken {
  const secret = resolveHmacSecret(explicitSecret);
  const nonce = randomBytes(12).toString('hex');
  const unsigned = `v1.${tableId}.${nonce}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  const rawToken = `${unsigned}.${signature}`;

  return {
    rawToken,
    tokenHash: hashQrToken(rawToken),
    tokenHint: `...${rawToken.slice(-8)}`,
  };
}

/**
 * Deterministic SHA-256 hex digest stored in `table_qr_codes.token_hash`.
 */
export function hashQrToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex');
}

/**
 * Constant-time HMAC verification before querying the database.
 */
export function verifyTableQrToken(
  rawToken: string,
  explicitSecret?: string | undefined
): SignedQrPayload | null {
  const secret = resolveHmacSecret(explicitSecret);
  const parts = rawToken.trim().split('.');
  if (parts.length !== 4) return null;

  const [version, tableId, nonce, providedSignature] = parts;
  if (version !== 'v1' || !tableId || !nonce || !providedSignature) {
    return null;
  }

  const unsigned = `${version}.${tableId}.${nonce}`;
  const expectedSignature = createHmac('sha256', secret)
    .update(unsigned)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSignature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  return {
    version: 'v1',
    tableId,
    nonce,
  };
}

/**
 * Renders a crisp high-error-correction SVG QR code for luxury table tent cards.
 */
export async function renderTableQrSvg(targetUrl: string): Promise<string> {
  return QRCode.toString(targetUrl, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: {
      dark: '#111111',
      light: '#F5F0E6',
    },
  });
}