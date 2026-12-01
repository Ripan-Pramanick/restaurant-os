import type { Paise } from '@restaurant-os/types';

export interface PrintableReceiptData {
  restaurantName: string;
  branchName: string;
  branchAddress: string;
  gstin?: string | null;
  fssai?: string | null;
  invoiceNumber: string;
  tableLabel: string;
  cashierName: string;
  issuedAtIso: string;
  items: Array<{
    name: string;
    quantity: number;
    lineTotalPaise: Paise;
  }>;
  subtotalPaise: Paise;
  discountPaise: Paise;
  serviceChargePaise: Paise;
  cgstPaise: Paise;
  sgstPaise: Paise;
  grandTotalPaise: Paise;
  paymentMethodLabel: string;
  openCashDrawer?: boolean;
}

function formatPlainINR(paise: Paise): string {
  return `Rs ${(paise / 100).toFixed(2)}`;
}

function padColumns(left: string, right: string, width = 42): string {
  const cleanLeft = left.slice(0, Math.max(1, width - right.length - 1));
  const spaces = Math.max(1, width - cleanLeft.length - right.length);
  return `${cleanLeft}${' '.repeat(spaces)}${right}`;
}

/**
 * Encodes an ESC/POS compatible byte stream for 80mm thermal receipt printers
 * (Epson TM-T82 / Star / Rugtek / TVS) with optional RJ11 cash-drawer pulse.
 */
export function buildEscPosReceiptBytes(receipt: PrintableReceiptData): Uint8Array {
  const bytes: number[] = [];
  const encoder = new TextEncoder();

  const pushBytes = (...values: number[]) => {
    bytes.push(...values);
  };
  const pushLine = (text: string) => {
    bytes.push(...encoder.encode(`${text}\n`));
  };

  // ESC @ — Initialize printer
  pushBytes(0x1b, 0x40);

  // Kick cash drawer on Pin 2 if requested (ESC p 0 25 250)
  if (receipt.openCashDrawer) {
    pushBytes(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  // Center align & Double-Height Restaurant Header
  pushBytes(0x1b, 0x61, 0x01); // ESC a 1 (Center)
  pushBytes(0x1b, 0x45, 0x01); // ESC E 1 (Bold ON)
  pushBytes(0x1d, 0x21, 0x11); // GS ! 0x11 (2x width, 2x height)
  pushLine(receipt.restaurantName.toUpperCase());
  pushBytes(0x1d, 0x21, 0x00); // Normal font size
  pushBytes(0x1b, 0x45, 0x00); // Bold OFF
  pushLine(receipt.branchName);
  pushLine(receipt.branchAddress);
  if (receipt.gstin) pushLine(`GSTIN: ${receipt.gstin}`);
  if (receipt.fssai) pushLine(`FSSAI: ${receipt.fssai}`);

  pushLine('------------------------------------------');
  pushBytes(0x1b, 0x61, 0x00); // Left align
  pushLine(padColumns(`Inv: ${receipt.invoiceNumber}`, receipt.tableLabel));
  pushLine(padColumns(`Cashier: ${receipt.cashierName}`, receipt.issuedAtIso.slice(0, 16).replace('T', ' ')));
  pushLine('------------------------------------------');

  for (const item of receipt.items) {
    const label = `${item.quantity}x ${item.name}`;
    pushLine(padColumns(label, formatPlainINR(item.lineTotalPaise)));
  }

  pushLine('------------------------------------------');
  pushLine(padColumns('Subtotal', formatPlainINR(receipt.subtotalPaise)));
  if (receipt.discountPaise > 0) {
    pushLine(padColumns('Discount', `-${formatPlainINR(receipt.discountPaise)}`));
  }
  if (receipt.serviceChargePaise > 0) {
    pushLine(padColumns('Service Charge', formatPlainINR(receipt.serviceChargePaise)));
  }
  pushLine(padColumns('CGST', formatPlainINR(receipt.cgstPaise)));
  pushLine(padColumns('SGST', formatPlainINR(receipt.sgstPaise)));
  pushLine('==========================================');

  pushBytes(0x1b, 0x45, 0x01);
  pushLine(padColumns('GRAND TOTAL', formatPlainINR(receipt.grandTotalPaise)));
  pushBytes(0x1b, 0x45, 0x00);
  pushLine(padColumns('Settled Via', receipt.paymentMethodLabel.toUpperCase()));
  pushLine('==========================================');

  pushBytes(0x1b, 0x61, 0x01);
  pushLine('Thank you for dining with us.');
  pushLine('');
  pushLine('');

  // GS V 66 0 — Feed and partial cut
  pushBytes(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}