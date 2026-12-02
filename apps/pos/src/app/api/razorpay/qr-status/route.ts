import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function cleanEnv(val?: string): string {
    return (val ?? '').trim().replace(/^["']|["']$/g, '');
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const qrId = (searchParams.get('qrId') ?? '').trim();
        if (!qrId) {
            return NextResponse.json({ error: 'qrId is required' }, { status: 400 });
        }

        const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
        const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
        if (!keyId || !keySecret) {
            return NextResponse.json({ error: 'Razorpay keys missing' }, { status: 500 });
        }

        const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpRes = await fetch(
            `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrId)}`,
            {
                headers: { Authorization: `Basic ${authHeader}` },
                cache: 'no-store',
            }
        );

        const data = (await rzpRes.json()) as {
            id?: string;
            status?: string;
            payment_amount?: number;
            payments_amount_received?: number;
            payments_count_received?: number;
        };

        if (!rzpRes.ok) {
            return NextResponse.json({ paid: false }, { status: 200 });
        }

        const expected = Number(data.payment_amount ?? 0);
        const received = Number(data.payments_amount_received ?? 0);
        const isPaid =
            (expected > 0 && received >= expected) ||
            (data.status === 'closed' && Number(data.payments_count_received ?? 0) > 0);

        let paymentId: string | undefined;
        if (isPaid) {
            const payListRes = await fetch(
                `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrId)}/payments`,
                {
                    headers: { Authorization: `Basic ${authHeader}` },
                    cache: 'no-store',
                }
            );
            if (payListRes.ok) {
                const payList = (await payListRes.json()) as {
                    items?: Array<{ id?: string }>;
                };
                paymentId = payList.items?.[0]?.id;
            }
        }

        return NextResponse.json({
            paid: isPaid,
            status: data.status,
            paymentId,
        });
    } catch {
        return NextResponse.json({ paid: false }, { status: 200 });
    }
}
