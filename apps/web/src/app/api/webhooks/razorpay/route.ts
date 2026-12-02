import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RazorpayPaymentEntity {
    id: string;
    order_id?: string | null;
    amount: number;
    currency: string;
    status: string;
    method?: string;
    notes?: Record<string, string>;
    error_description?: string | null;
}

interface RazorpayOrderEntity {
    id: string;
    amount: number;
    amount_paid: number;
    currency: string;
    receipt?: string | null;
    status: string;
    notes?: Record<string, string>;
}

interface RazorpayWebhookPayload {
    event: string;
    payload?: {
        payment?: { entity: RazorpayPaymentEntity };
        order?: { entity: RazorpayOrderEntity };
    };
}

function verifyRazorpaySignature(
    rawBody: string,
    signature: string | null,
    secret: string
): boolean {
    if (!signature) return false;
    const expectedHex = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');

    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedHex, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length) return false;
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}

function getSupabaseAdminClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    }

    return createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
}

export async function GET() {
    return NextResponse.json(
        { ok: true, endpoint: '/api/webhooks/razorpay' },
        { status: 200 }
    );
}

export async function POST(request: Request) {
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
    if (!webhookSecret) {
        return NextResponse.json(
            { error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' },
            { status: 500 }
        );
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    if (!verifyRazorpaySignature(rawBody, signature, webhookSecret)) {
        return NextResponse.json(
            { error: 'Invalid Razorpay webhook signature.' },
            { status: 401 }
        );
    }

    let body: RazorpayWebhookPayload;
    try {
        body = JSON.parse(rawBody) as RazorpayWebhookPayload;
    } catch {
        return NextResponse.json({ error: 'Malformed JSON payload.' }, { status: 400 });
    }

    const event = body.event;
    const payment = body.payload?.payment?.entity;
    const rzpOrder = body.payload?.order?.entity;

    const internalOrderId =
        payment?.notes?.order_id ?? rzpOrder?.notes?.order_id ?? null;
    const internalOrderNumber =
        payment?.notes?.order_number ??
        rzpOrder?.notes?.order_number ??
        rzpOrder?.receipt ??
        null;

    try {
        const supabase = getSupabaseAdminClient();

        if (event === 'payment.captured' || event === 'order.paid') {
            let targetOrderId = internalOrderId;

            if (!targetOrderId && internalOrderNumber) {
                const { data: orderRow } = await supabase
                    .from('orders')
                    .select('id')
                    .eq('order_number', internalOrderNumber)
                    .maybeSingle();

                targetOrderId = orderRow?.id ?? null;
            }

            if (targetOrderId) {
                await supabase
                    .from('orders')
                    .update({ payment_status: 'paid' })
                    .eq('id', targetOrderId)
                    .neq('payment_status', 'paid');

                await supabase
                    .from('payments')
                    .update({
                        status: 'captured',
                        gateway_payment_id: payment?.id ?? null,
                    })
                    .eq('order_id', targetOrderId);
            }
        } else if (event === 'payment.failed' && internalOrderId) {
            await supabase
                .from('payments')
                .update({
                    status: 'failed',
                    failure_reason: payment?.error_description ?? 'Payment failed at gateway',
                })
                .eq('order_id', internalOrderId)
                .neq('status', 'captured');
        }

        return NextResponse.json({ received: true, event }, { status: 200 });
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Webhook processing error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
