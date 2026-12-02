import { NextResponse } from 'next/server';

export async function POST(request: Request) {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID ?? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;

        if (!keyId || !keySecret) {
            return NextResponse.json(
                { error: 'Razorpay API keys are not configured on POS server.' },
                { status: 500 }
            );
        }

        const body = (await request.json()) as { amountPaise?: number; receipt?: string };
        const amountPaise = Math.round(Number(body.amountPaise ?? 0));
        if (amountPaise <= 0) {
            return NextResponse.json({ error: 'Invalid payment amount.' }, { status: 400 });
        }

        const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
                Authorization: `Basic ${authHeader}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                amount: amountPaise,
                currency: 'INR',
                receipt: body.receipt ?? `pos-${Date.now()}`,
            }),
        });

        const data = (await rzpRes.json()) as {
            id?: string;
            amount?: number;
            currency?: string;
            error?: { description?: string };
        };

        if (!rzpRes.ok || !data.id) {
            return NextResponse.json(
                { error: data.error?.description ?? 'Razorpay order creation failed.' },
                { status: rzpRes.status || 500 }
            );
        }

        return NextResponse.json({
            id: data.id,
            amount: data.amount,
            currency: data.currency,
        });
    } catch {
        return NextResponse.json({ error: 'Unexpected Razorpay order error.' }, { status: 500 });
    }
}
