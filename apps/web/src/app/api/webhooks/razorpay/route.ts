import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@restaurant-os/database';
import { verifyRazorpayWebhookSignature } from '@restaurant-os/payment-engine';

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ ok: false, error: 'Invalid webhook signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody) as {
      event: string;
      payload?: {
        payment?: {
          entity?: {
            id: string;
            order_id: string;
            amount: number;
            notes?: {
              tenant_id?: string;
              branch_id?: string;
              invoice_id?: string;
            };
          };
        };
      };
    };

    if (event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity;
      const tenantId = payment?.notes?.tenant_id;
      const branchId = payment?.notes?.branch_id;
      const invoiceId = payment?.notes?.invoice_id;

      if (payment && tenantId && branchId && invoiceId) {
        const serviceSupabase = createSupabaseServiceClient();
        await serviceSupabase.rpc('record_invoice_payment', {
          p_tenant_id: tenantId,
          p_branch_id: branchId,
          p_invoice_id: invoiceId,
          p_idempotency_key: `rzp-wh-${payment.id}`,
          p_method: 'razorpay_online',
          p_amount_paise: payment.amount,
          p_gateway_order_id: payment.order_id,
          p_gateway_payment_id: payment.id,
          p_gateway_signature: signature,
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}