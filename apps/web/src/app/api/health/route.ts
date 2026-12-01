import { NextResponse } from 'next/server';
import { createSupabaseServiceClient } from '@restaurant-os/database';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  try {
    const supabase = createSupabaseServiceClient();
    const { count, error } = await supabase
      .from('plans')
      .select('id', { count: 'exact', head: true });

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          service: 'restaurant-os-web',
          database: 'degraded',
          error: error.message,
          latencyMs: Date.now() - startedAt,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        service: 'restaurant-os-web',
        database: 'connected',
        plansCount: count ?? 0,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        service: 'restaurant-os-web',
        error: err instanceof Error ? err.message : 'Health check failed',
      },
      { status: 500 }
    );
  }
}