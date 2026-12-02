import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
    try {
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keySecret) {
            return NextResponse.json({ error: 'RAZORPAY_KEY_SECRET missing.' }, { status: 500 });
        }

        const body = (await request.json()) as {
            razorpay_order_id?: string;
            razorpay_payment_id?: string;
            razorpay_signature?: string;
        };

        if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
            return NextResponse.json({ error: 'Missing Razorpay signature fields.' }, { status: 400 });
        }

        const expectedSignature = crypto
            .createHmac('sha256', keySecret)
            .update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`)
            .digest('hex');

        if (expectedSignature !== body.razorpay_signature) {
            return NextResponse.json({ error: 'Invalid payment signature.' }, { status: 400 });
        }

        return NextResponse.json({ verified: true });
    } catch {
        return NextResponse.json({ error: 'Verification error.' }, { status: 500 });
    }
}
