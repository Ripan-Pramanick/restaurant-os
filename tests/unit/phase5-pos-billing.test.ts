import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  calculateEqualSplitSharesPaise,
  calculateGstInvoicePaise,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../../packages/payment-engine/src';
import {
  buildEscPosReceiptBytes,
  buildGstInvoicePdfBytes,
} from '../../packages/printer/src';
import { toPaise } from '../../packages/types/src';

describe('GST Invoice Math & Split Bill Precision', () => {
  it('calculates integer paise CGST, SGST, service charge, and discounts accurately', () => {
    const result = calculateGstInvoicePaise({
      subtotalPaise: toPaise(100000), // ₹1,000.00
      discountPaise: toPaise(10000), // ₹100.00 discount -> ₹900.00 taxable
      serviceChargeBps: 500, // 5% -> ₹45.00
      cgstBps: 250, // 2.5% -> ₹22.50
      sgstBps: 250, // 2.5% -> ₹22.50
      tipPaise: toPaise(5000), // ₹50.00 tip
    });

    expect(result.taxableSubtotalPaise).toBe(90000);
    expect(result.serviceChargePaise).toBe(4500);
    expect(result.cgstPaise).toBe(2250);
    expect(result.sgstPaise).toBe(2250);
    expect(result.grandTotalPaise).toBe(104000); // ₹1,040.00
  });

  it('splits ₹100.00 (10,000 paise) 3 ways without losing a single paisa', () => {
    const shares = calculateEqualSplitSharesPaise(toPaise(10000), 3);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
  });
});

describe('Razorpay Payment & Webhook HMAC-SHA256 Verification', () => {
  const secret = 'rzp_test_secret_1234567890abcdef';

  it('verifies authentic checkout signatures and rejects tampered payloads', () => {
    const orderId = 'order_P9x82kL91m';
    const paymentId = 'pay_Q1z77pM02n';
    const validSig = createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
        explicitSecret: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_TAMPERED',
        razorpaySignature: validSig,
        explicitSecret: secret,
      })
    ).toBe(false);
  });

  it('verifies incoming Razorpay webhook signatures', () => {
    const body = JSON.stringify({ event: 'payment.captured' });
    const whSig = createHmac('sha256', secret).update(body).digest('hex');

    expect(verifyRazorpayWebhookSignature(body, whSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, 'forged_sig', secret)).toBe(false);
  });
});

describe('ESC/POS Thermal Printer & GST PDF Invoice Generator', () => {
  const sampleReceipt = {
    restaurantName: 'Luxe Dine Hospitality',
    branchName: 'Park Street Flagship',
    branchAddress: '24 Park Street, Kolkata',
    gstin: '19AABCU9603R1ZM',
    invoiceNumber: 'INV-2611-00001',
    tableLabel: 'Table T-04',
    cashierName: 'cashier@luxedine.in',
    issuedAtIso: '2026-11-30T20:30:00.000Z',
    items: [{ name: 'Murgh Malai Kebab', quantity: 2, lineTotalPaise: toPaise(85000) }],
    subtotalPaise: toPaise(85000),
    discountPaise: toPaise(0),
    serviceChargePaise: toPaise(0),
    cgstPaise: toPaise(2125),
    sgstPaise: toPaise(2125),
    grandTotalPaise: toPaise(89250),
    paymentMethodLabel: 'CASH',
    openCashDrawer: true,
  };

  it('encodes ESC/POS init, cash drawer kick pulse, and paper cut commands', () => {
    const bytes = buildEscPosReceiptBytes(sampleReceipt);
    expect(bytes[0]).toBe(0x1b); // ESC
    expect(bytes[1]).toBe(0x40); // @ (Init)
    expect(bytes[2]).toBe(0x1b); // ESC
    expect(bytes[3]).toBe(0x70); // p (Cash Drawer Kick)
    expect(bytes.byteLength).toBeGreaterThan(200);
  });

  it('generates a valid %PDF-1.4 binary document for GST tax invoices', () => {
    const pdfBytes = buildGstInvoicePdfBytes(sampleReceipt);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
    expect(header).toBe('%PDF-1.4');
  });
});