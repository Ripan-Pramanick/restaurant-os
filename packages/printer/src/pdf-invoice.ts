import type { PrintableReceiptData } from './escpos';

function escapePdfText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates a self-contained, zero-dependency GST Tax Invoice PDF (v1.4)
 * for instant browser download or archival in Supabase Storage.
 */
export function buildGstInvoicePdfBytes(receipt: PrintableReceiptData): Uint8Array {
  const lines: string[] = [
    `${receipt.restaurantName} — TAX INVOICE`,
    `${receipt.branchName} | ${receipt.branchAddress}`,
    receipt.gstin ? `GSTIN: ${receipt.gstin}` : 'GSTIN: Unregistered',
    `Invoice #: ${receipt.invoiceNumber} | ${receipt.tableLabel}`,
    `Date: ${receipt.issuedAtIso} | Cashier: ${receipt.cashierName}`,
    '--------------------------------------------------------------------',
    ...receipt.items.map(
      (i) => `${i.quantity} x ${i.name}  --->  INR ${(i.lineTotalPaise / 100).toFixed(2)}`
    ),
    '--------------------------------------------------------------------',
    `Subtotal: INR ${(receipt.subtotalPaise / 100).toFixed(2)}`,
    `Discount: -INR ${(receipt.discountPaise / 100).toFixed(2)}`,
    `Service Charge: INR ${(receipt.serviceChargePaise / 100).toFixed(2)}`,
    `CGST: INR ${(receipt.cgstPaise / 100).toFixed(2)} | SGST: INR ${(receipt.sgstPaise / 100).toFixed(2)}`,
    `GRAND TOTAL: INR ${(receipt.grandTotalPaise / 100).toFixed(2)} (${receipt.paymentMethodLabel})`,
  ];

  const textOps = lines
    .map((line, idx) => {
      const y = 780 - idx * 18;
      return `BT /F1 10 Tf 48 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj',
    `5 0 obj << /Length ${textOps.length} >> stream\n${textOps}\nendstream endobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    const off = offsets[i] ?? 0;
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}