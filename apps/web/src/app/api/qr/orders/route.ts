import { NextResponse, type NextRequest } from 'next/server';
import { checkRateLimit } from '@restaurant-os/auth';
import { createSupabaseServiceClient } from '@restaurant-os/database';
import { placeCustomerQrOrder } from '@restaurant-os/order-engine';

export async function POST(request: NextRequest) {
  const forwardedFor = request.headers.get('x-forwarded-for') ?? 'unknown-client';
  const rate = checkRateLimit({
    key: `qr-order:${forwardedFor}`,
    limit: 20,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many order requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rate.resetAtMs - Date.now()) / 1000)),
        },
      }
    );
  }

  try {
    const body = (await request.json()) as unknown;
    const serviceSupabase = createSupabaseServiceClient();
    const result = await placeCustomerQrOrder(serviceSupabase, body as never);

    return NextResponse.json({ ok: true, data: result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to submit order';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}