import { toPaise, type Paise } from '@restaurant-os/types';

export interface GstInvoiceMathInput {
  subtotalPaise: Paise;
  discountPaise: Paise;
  serviceChargeBps: number;
  cgstBps: number;
  sgstBps: number;
  tipPaise: Paise;
}

export interface GstInvoiceMathResult {
  taxableSubtotalPaise: Paise;
  serviceChargePaise: Paise;
  cgstPaise: Paise;
  sgstPaise: Paise;
  totalTaxPaise: Paise;
  grandTotalPaise: Paise;
}

/**
 * Pure integer paise GST & Service Charge calculation.
 * Never uses floating-point currency values.
 */
export function calculateGstInvoicePaise(input: GstInvoiceMathInput): GstInvoiceMathResult {
  const effectiveDiscount = Math.min(input.subtotalPaise, Math.max(0, input.discountPaise));
  const taxableSubtotal = Math.max(0, input.subtotalPaise - effectiveDiscount);
  const serviceCharge = Math.round((taxableSubtotal * input.serviceChargeBps) / 10000);
  const cgst = Math.round((taxableSubtotal * input.cgstBps) / 10000);
  const sgst = Math.round((taxableSubtotal * input.sgstBps) / 10000);
  const totalTax = cgst + sgst;
  const grandTotal = taxableSubtotal + serviceCharge + totalTax + Math.max(0, input.tipPaise);

  return {
    taxableSubtotalPaise: toPaise(taxableSubtotal),
    serviceChargePaise: toPaise(serviceCharge),
    cgstPaise: toPaise(cgst),
    sgstPaise: toPaise(sgst),
    totalTaxPaise: toPaise(totalTax),
    grandTotalPaise: toPaise(grandTotal),
  };
}

/**
 * Splits an integer paise total equally into N ways while guaranteeing the sum
 * of all shares equals `totalPaise` to the exact single paisa.
 */
export function calculateEqualSplitSharesPaise(totalPaise: Paise, ways: number): Paise[] {
  if (!Number.isInteger(ways) || ways < 1 || ways > 50) {
    throw new Error(`Invalid split count: ${ways}`);
  }
  const baseShare = Math.floor(totalPaise / ways);
  const remainder = totalPaise - baseShare * ways;

  return Array.from({ length: ways }, (_, index) =>
    toPaise(index < remainder ? baseShare + 1 : baseShare)
  );
}