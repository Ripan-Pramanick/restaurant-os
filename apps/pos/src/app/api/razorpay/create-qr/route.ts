import { NextResponse } from 'next/server';

function cleanEnv(val?: string): string {
    return (val ?? '').trim().replace(/^["']|["']$/g, '');
}

export async function POST(request: Request) {
    try {
        const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
        const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);

        if (!keyId || !keySecret) {
            return NextResponse.json({ error: 'Razorpay keys missing' }, { status: 500 });
        }

        const body = (await request.json()) as {
            amountPaise?: number;
            tableLabel?: string;
            restaurantName?: string;
        };

        const amountPaise = Math.round(Number(body.amountPaise ?? 0));
        if (amountPaise <= 0) {
            return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
        }

        const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const closeBy = Math.floor(Date.now() / 1000) + 15 * 60;

        const rzpRes = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
            method: 'POST',
            headers: {
                Authorization: `Basic ${authHeader}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                type: 'upi_qr',
                name: (body.restaurantName ?? 'Restaurant POS').slice(0, 40),
                usage: 'single_use',
                fixed_amount: true,
                payment_amount: amountPaise,
                description: (body.tableLabel ?? 'POS Bill').slice(0, 100),
                close_by: closeBy,
            }),
        });

        const data = (await rzpRes.json()) as {
            id?: string;
            image_url?: string;
            error?: { description?: string };
        };

        if (!rzpRes.ok || !data.id) {
            return NextResponse.json(
                { error: data.error?.description ?? 'Failed to create dynamic QR' },
                { status: rzpRes.status || 500 }
            );
        }

        return NextResponse.json({
            qrId: data.id,
            imageUrl: data.image_url,
        });
    } catch {
        return NextResponse.json({ error: 'Unexpected QR creation error' }, { status: 500 });
    }
}
