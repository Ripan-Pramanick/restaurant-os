import { NextResponse, type NextRequest } from 'next/server';
import { checkRateLimit } from '@restaurant-os/auth';
import { createSupabaseServiceClient } from '@restaurant-os/database';
import { triggerTableServiceRequest } from '@restaurant-os/order-engine';

export async function POST(request: NextRequest) {
  const forwardedFor = request.headers.get('x-forwarded-for') ?? 'unknown-client';
  const rate = checkRateLimit({
    key: `qr-service:${forwardedFor}`,
    limit: 12,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Service alert already sent. A steward will be with you shortly.' },
      { status: 429 }
    );
  }

  try {
    const body = (await request.json()) as unknown;
    const serviceSupabase = createSupabaseServiceClient();
    const result = await triggerTableServiceRequest(serviceSupabase, body as never);

    return NextResponse.json({ ok: true, data: result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to send table request';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}