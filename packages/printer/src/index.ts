import type { Paise } from '@restaurant-os/types';

export interface GstInvoiceLineItem {
    name: string;
    quantity: number;
    lineTotalPaise: Paise;
}

export interface EmbeddedLogoJpeg {
    bytes: Uint8Array;
    width: number;
    height: number;
}

export interface GstInvoicePdfInput {
    restaurantName: string;
    branchName: string;
    branchAddress: string;
    gstin: string | null;
    invoiceNumber: string;
    tableLabel: string;
    cashierName: string;
    issuedAtIso: string;
    items: GstInvoiceLineItem[];
    subtotalPaise: Paise;
    discountPaise: Paise;
    serviceChargePaise: Paise;
    cgstPaise: Paise;
    sgstPaise: Paise;
    grandTotalPaise: Paise;
    paymentMethodLabel: string;
    logoJpeg?: EmbeddedLogoJpeg | undefined;
}

type Rgb = [number, number, number];
type FontKey = 'F1' | 'F2' | 'F3';

function sanitizePdfText(raw: string): string {
    return String(raw ?? '')
        .replace(/\u20B9/g, 'INR ')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
        .trim();
}

function formatInrPlain(paise: number): string {
    const val = (Number(paise || 0) / 100).toFixed(2);
    return `INR ${val}`;
}

function formatDisplayDate(iso: string): string {
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return iso;
    }
}

function estimateTextWidth(text: string, fontSize: number, font: FontKey): number {
    const factor = font === 'F2' ? 0.56 : font === 'F3' ? 0.54 : 0.52;
    let units = 0;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i] ?? ' ';
        if ('iIl1.,:|! '.includes(ch)) units += 0.52;
        else if ('mwMW@%'.includes(ch)) units += 1.45;
        else if (ch >= 'A' && ch <= 'Z') units += 1.15;
        else units += 1.0;
    }
    return units * fontSize * factor;
}

function truncateToWidth(text: string, maxWidth: number, fontSize: number, font: FontKey): string {
    const clean = sanitizePdfText(text);
    if (estimateTextWidth(clean, fontSize, font) <= maxWidth) return clean;
    let out = clean;
    while (out.length > 3 && estimateTextWidth(`${out}...`, fontSize, font) > maxWidth) {
        out = out.slice(0, -1);
    }
    return `${out}...`;
}

export function buildGstInvoicePdfBytes(input: GstInvoicePdfInput): Uint8Array {
    const PAGE_W = 595.28;
    const PAGE_H = 841.89;
    const LEFT = 36;
    const RIGHT = PAGE_W - 36;
    const CONTENT_W = RIGHT - LEFT;

    const toY = (top: number): number => PAGE_H - top;
    const rgbFill = ([r, g, b]: Rgb) => `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`;
    const rgbStroke = ([r, g, b]: Rgb) => `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`;

    const ops: string[] = [];

    const drawRect = (
        x: number,
        top: number,
        w: number,
        h: number,
        fill?: Rgb,
        stroke?: Rgb,
        lineWidth = 0.75
    ) => {
        const y = toY(top + h);
        ops.push('q');
        if (fill) ops.push(rgbFill(fill));
        if (stroke) {
            ops.push(rgbStroke(stroke));
            ops.push(`${lineWidth.toFixed(2)} w`);
        }
        ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
        if (fill && stroke) ops.push('B');
        else if (fill) ops.push('f');
        else if (stroke) ops.push('S');
        ops.push('Q');
    };

    const drawRoundRect = (
        x: number,
        top: number,
        w: number,
        h: number,
        r: number,
        fill?: Rgb,
        stroke?: Rgb,
        lineWidth = 0.75
    ) => {
        const y0 = toY(top + h);
        const y1 = toY(top);
        const x0 = x;
        const x1 = x + w;
        const k = r * 0.55228475;

        ops.push('q');
        if (fill) ops.push(rgbFill(fill));
        if (stroke) {
            ops.push(rgbStroke(stroke));
            ops.push(`${lineWidth.toFixed(2)} w`);
        }
        ops.push(`${(x0 + r).toFixed(2)} ${y0.toFixed(2)} m`);
        ops.push(`${(x1 - r).toFixed(2)} ${y0.toFixed(2)} l`);
        ops.push(
            `${(x1 - r + k).toFixed(2)} ${y0.toFixed(2)} ${x1.toFixed(2)} ${(y0 + r - k).toFixed(2)} ${x1.toFixed(2)} ${(y0 + r).toFixed(2)} c`
        );
        ops.push(`${x1.toFixed(2)} ${(y1 - r).toFixed(2)} l`);
        ops.push(
            `${x1.toFixed(2)} ${(y1 - r + k).toFixed(2)} ${(x1 - r + k).toFixed(2)} ${y1.toFixed(2)} ${(x1 - r).toFixed(2)} ${y1.toFixed(2)} c`
        );
        ops.push(`${(x0 + r).toFixed(2)} ${y1.toFixed(2)} l`);
        ops.push(
            `${(x0 + r - k).toFixed(2)} ${y1.toFixed(2)} ${x0.toFixed(2)} ${(y1 - r + k).toFixed(2)} ${x0.toFixed(2)} ${(y1 - r).toFixed(2)} c`
        );
        ops.push(`${x0.toFixed(2)} ${(y0 + r).toFixed(2)} l`);
        ops.push(
            `${x0.toFixed(2)} ${(y0 + r - k).toFixed(2)} ${(x0 + r - k).toFixed(2)} ${y0.toFixed(2)} ${(x0 + r).toFixed(2)} ${y0.toFixed(2)} c`
        );
        ops.push('h');
        if (fill && stroke) ops.push('B');
        else if (fill) ops.push('f');
        else if (stroke) ops.push('S');
        ops.push('Q');
    };

    const drawLine = (x1: number, top1: number, x2: number, top2: number, color: Rgb, width = 0.75) => {
        ops.push('q');
        ops.push(rgbStroke(color));
        ops.push(`${width.toFixed(2)} w`);
        ops.push(`${x1.toFixed(2)} ${toY(top1).toFixed(2)} m ${x2.toFixed(2)} ${toY(top2).toFixed(2)} l S`);
        ops.push('Q');
    };

    const drawText = (
        rawText: string,
        x: number,
        topBaseline: number,
        fontSize: number,
        font: FontKey,
        color: Rgb,
        align: 'left' | 'right' | 'center' = 'left'
    ) => {
        const text = sanitizePdfText(rawText);
        if (!text) return;
        const w = estimateTextWidth(text, fontSize, font);
        let drawX = x;
        if (align === 'right') drawX = x - w;
        else if (align === 'center') drawX = x - w / 2;

        ops.push('BT');
        ops.push(`/${font} ${fontSize.toFixed(1)} Tf`);
        ops.push(rgbFill(color));
        ops.push(`${drawX.toFixed(2)} ${toY(topBaseline).toFixed(2)} Td`);
        ops.push(`(${text}) Tj`);
        ops.push('ET');
    };

    // Palette matching luxe_dine_tax_invoice_with_logo.pdf
    const INK: Rgb = [0.075, 0.085, 0.11];
    const OBSIDIAN: Rgb = [0.08, 0.08, 0.095];
    const GOLD: Rgb = [0.76, 0.58, 0.18];
    const GOLD_LIGHT: Rgb = [0.99, 0.97, 0.92];
    const SLATE: Rgb = [0.33, 0.36, 0.42];
    const MUTED: Rgb = [0.52, 0.55, 0.6];
    const CARD_BG: Rgb = [0.975, 0.978, 0.985];
    const BORDER: Rgb = [0.88, 0.89, 0.91];
    const WHITE: Rgb = [1, 1, 1];

    // 1. HEADER SECTION (Logo + Restaurant Info on Left, Customer Copy / Tax Invoice on Right)
    if (input.logoJpeg && input.logoJpeg.bytes.byteLength > 0) {
        const logoSize = 48;
        const logoX = LEFT;
        const logoYBottom = toY(32 + logoSize);
        ops.push('q');
        ops.push(`${logoSize} 0 0 ${logoSize} ${logoX.toFixed(2)} ${logoYBottom.toFixed(2)} cm`);
        ops.push('/Im1 Do');
        ops.push('Q');
    } else {
        drawRoundRect(LEFT, 32, 48, 48, 24, OBSIDIAN, GOLD, 1.2);
        const initial = sanitizePdfText(input.restaurantName).charAt(0).toUpperCase() || 'R';
        drawText(initial, LEFT + 24, 63, 20, 'F3', GOLD, 'center');
    }

    const brandX = LEFT + 58;
    const rawName = sanitizePdfText(input.restaurantName || 'Luxe Dine Hospitality');
    const nameParts = rawName.split(/\s+/);
    const hasHospitality =
        nameParts.length > 2 && nameParts[nameParts.length - 1]?.toLowerCase() === 'hospitality';
    const primaryBrand = hasHospitality ? nameParts.slice(0, -1).join(' ') : rawName;
    const subBrand = hasHospitality ? 'HOSPITALITY' : 'FINE DINING & HOSPITALITY';

    drawText(truncateToWidth(primaryBrand, 250, 18, 'F3'), brandX, 47, 18, 'F3', INK);
    drawText(subBrand, brandX, 59, 7.5, 'F2', GOLD);

    const branchLine = `${input.branchName} | ${input.branchAddress}`;
    drawText(truncateToWidth(branchLine, 290, 7.8, 'F1'), brandX, 73, 7.8, 'F1', SLATE);

    if (input.gstin) {
        drawText(`GSTIN: ${input.gstin}`, brandX, 85, 8, 'F2', INK);
    }

    // Right Header Column
    drawRoundRect(RIGHT - 94, 30, 94, 16, 8, GOLD_LIGHT, GOLD, 0.75);
    drawText('CUSTOMER COPY', RIGHT - 47, 40.5, 7, 'F2', GOLD, 'center');

    drawText('TAX INVOICE', RIGHT, 64, 17, 'F2', INK, 'right');
    drawText('RESTAURANT BILLING', RIGHT, 76, 7.2, 'F2', MUTED, 'right');

    const payLabel = `PAYMENT: ${(input.paymentMethodLabel || 'UPI').toUpperCase()}`;
    const payPillW = Math.max(88, estimateTextWidth(payLabel, 7.2, 'F2') + 18);
    drawRoundRect(RIGHT - payPillW, 83, payPillW, 17, 8.5, OBSIDIAN);
    drawText(payLabel, RIGHT - payPillW / 2, 94, 7.2, 'F2', [0.92, 0.78, 0.36], 'center');

    drawLine(LEFT, 108, RIGHT, 108, GOLD, 1.2);

    // 2. METADATA CARDS ROW (INVOICE DETAILS + SERVICE DETAILS)
    const cardTop = 118;
    const cardH = 78;
    const cardGap = 14;
    const cardW = (CONTENT_W - cardGap) / 2;

    // Left Card: INVOICE DETAILS
    drawRoundRect(LEFT, cardTop, cardW, cardH, 8, CARD_BG, BORDER, 0.75);
    drawText('INVOICE DETAILS', LEFT + 12, cardTop + 15, 7.5, 'F2', GOLD);

    drawText('INVOICE NUMBER', LEFT + 12, cardTop + 31, 7.5, 'F1', MUTED);
    drawText(input.invoiceNumber, LEFT + cardW - 12, cardTop + 31, 8.5, 'F2', INK, 'right');

    drawText('DATE & TIME', LEFT + 12, cardTop + 47, 7.5, 'F1', MUTED);
    drawText(formatDisplayDate(input.issuedAtIso), LEFT + cardW - 12, cardTop + 47, 8.5, 'F2', INK, 'right');

    drawText('TABLE', LEFT + 12, cardTop + 63, 7.5, 'F1', MUTED);
    drawText(input.tableLabel, LEFT + cardW - 12, cardTop + 63, 8.5, 'F2', INK, 'right');

    // Right Card: BILLING SUMMARY
    const rightCardX = LEFT + cardW + cardGap;
    const totalItemCount = input.items.reduce((acc, it) => acc + Math.max(1, it.quantity), 0);
    const itemCountText = `${totalItemCount} ${totalItemCount === 1 ? 'ITEM' : 'ITEMS'}`;

    drawRoundRect(rightCardX, cardTop, cardW, cardH, 8, CARD_BG, BORDER, 0.75);
    drawText('BILLING & SERVICE', rightCardX + 12, cardTop + 15, 7.5, 'F2', GOLD);

    drawText('CASHIER', rightCardX + 12, cardTop + 31, 7.5, 'F1', MUTED);
    drawText(
        truncateToWidth(input.cashierName || 'POS Counter', 145, 8.2, 'F2'),
        rightCardX + cardW - 12,
        cardTop + 31,
        8.2,
        'F2',
        INK,
        'right'
    );

    drawText('ORDER ITEMS', rightCardX + 12, cardTop + 47, 7.5, 'F1', MUTED);
    drawText(itemCountText, rightCardX + cardW - 12, cardTop + 47, 8.5, 'F2', INK, 'right');

    drawText('PAYMENT METHOD', rightCardX + 12, cardTop + 63, 7.5, 'F1', MUTED);
    drawText(
        (input.paymentMethodLabel || 'UPI').toUpperCase(),
        rightCardX + cardW - 12,
        cardTop + 63,
        8.5,
        'F2',
        INK,
        'right'
    );

    // 3. ORDER SUMMARY TABLE
    const sectionTop = cardTop + cardH + 20;
    drawText('Order Summary', LEFT, sectionTop, 11, 'F2', INK);

    const tableTop = sectionTop + 10;
    const headerH = 24;
    drawRoundRect(LEFT, tableTop, CONTENT_W, headerH, 5, OBSIDIAN);

    const colDescX = LEFT + 12;
    const colQtyX = LEFT + 315;
    const colUnitX = RIGHT - 110;
    const colAmtX = RIGHT - 12;

    drawText('DESCRIPTION', colDescX, tableTop + 15, 7.5, 'F2', [0.92, 0.78, 0.36]);
    drawText('QTY', colQtyX, tableTop + 15, 7.5, 'F2', [0.92, 0.78, 0.36], 'center');
    drawText('UNIT PRICE', colUnitX, tableTop + 15, 7.5, 'F2', [0.92, 0.78, 0.36], 'right');
    drawText('AMOUNT', colAmtX, tableTop + 15, 7.5, 'F2', [0.92, 0.78, 0.36], 'right');

    const rows =
        input.items.length > 0
            ? input.items
            : [{ name: 'Restaurant Order', quantity: 1, lineTotalPaise: input.subtotalPaise }];

    const maxVisibleRows = 14;
    const visibleRows = rows.slice(0, maxVisibleRows);
    const rowH = 31;
    let cursorTop = tableTop + headerH;

    visibleRows.forEach((item, idx) => {
        const bg: Rgb = idx % 2 === 0 ? WHITE : [0.985, 0.986, 0.99];
        drawRect(LEFT, cursorTop, CONTENT_W, rowH, bg);
        drawLine(LEFT, cursorTop + rowH, RIGHT, cursorTop + rowH, BORDER, 0.5);

        const qty = Math.max(1, Number(item.quantity || 1));
        const unitPaise = Math.round(Number(item.lineTotalPaise || 0) / qty);

        drawText(
            truncateToWidth(item.name, 250, 9, 'F2'),
            colDescX,
            cursorTop + 13,
            9,
            'F2',
            INK
        );
        drawText('Food item', colDescX, cursorTop + 24, 7, 'F1', MUTED);

        drawText(String(qty), colQtyX, cursorTop + 18, 9, 'F2', INK, 'center');
        drawText(formatInrPlain(unitPaise), colUnitX, cursorTop + 18, 8.5, 'F1', SLATE, 'right');
        drawText(formatInrPlain(item.lineTotalPaise), colAmtX, cursorTop + 18, 9, 'F2', INK, 'right');

        cursorTop += rowH;
    });

    if (rows.length > maxVisibleRows) {
        drawRect(LEFT, cursorTop, CONTENT_W, 22, CARD_BG);
        drawText(
            `+ ${rows.length - maxVisibleRows} additional item(s) included in subtotal`,
            colDescX,
            cursorTop + 14,
            7.5,
            'F1',
            MUTED
        );
        cursorTop += 22;
    }

    // Outer border around table rows
    drawRect(LEFT, tableTop + headerH, CONTENT_W, cursorTop - (tableTop + headerH), undefined, BORDER, 0.75);

    // 4. BOTTOM SECTION: LEFT THANK YOU NOTE + RIGHT TOTALS CARD
    const totalsTop = cursorTop + 18;
    const totalsW = 236;
    const totalsX = RIGHT - totalsW;

    // Left Hospitality Message
    drawText('Thank you for dining with us.', LEFT, totalsTop + 14, 9.5, 'F2', INK);
    drawText('We hope to serve you again soon.', LEFT, totalsTop + 28, 8, 'F1', SLATE);
    drawText('A wonderful meal begins with a warm welcome.', LEFT, totalsTop + 41, 8, 'F1', MUTED);
    drawText(`Timestamp: ${input.issuedAtIso}`, LEFT, totalsTop + 60, 7, 'F1', MUTED);

    // Right Breakdown Card
    const breakdownH = 92;
    drawRoundRect(totalsX, totalsTop, totalsW, breakdownH, 8, CARD_BG, BORDER, 0.75);

    const drawTotalRow = (label: string, value: string, rowTop: number, valColor: Rgb = INK) => {
        drawText(label, totalsX + 12, rowTop, 8, 'F1', SLATE);
        drawText(value, RIGHT - 12, rowTop, 8.2, 'F2', valColor, 'right');
    };

    drawTotalRow('Subtotal', formatInrPlain(input.subtotalPaise), totalsTop + 16);
    drawTotalRow(
        'Discount',
        input.discountPaise > 0 ? `- ${formatInrPlain(input.discountPaise)}` : formatInrPlain(0),
        totalsTop + 32,
        input.discountPaise > 0 ? [0.12, 0.55, 0.34] : INK
    );
    drawTotalRow('Service Charge', formatInrPlain(input.serviceChargePaise), totalsTop + 48);
    drawTotalRow('CGST', formatInrPlain(input.cgstPaise), totalsTop + 64);
    drawTotalRow('SGST', formatInrPlain(input.sgstPaise), totalsTop + 80);

    // Highlighted GRAND TOTAL Bar
    const grandTop = totalsTop + breakdownH + 6;
    drawRoundRect(totalsX, grandTop, totalsW, 28, 7, OBSIDIAN);
    drawText('GRAND TOTAL', totalsX + 12, grandTop + 17.5, 9, 'F2', WHITE);
    drawText(formatInrPlain(input.grandTotalPaise), RIGHT - 12, grandTop + 18, 10.5, 'F2', [0.92, 0.78, 0.36], 'right');

    // 5. PAGE FOOTER
    const footerRuleTop = PAGE_H - 42;
    drawLine(LEFT, footerRuleTop, RIGHT, footerRuleTop, BORDER, 0.75);
    drawText(`${input.restaurantName} | ${input.branchName}`, LEFT, PAGE_H - 27, 7.5, 'F1', MUTED);
    drawText(payLabel, RIGHT, PAGE_H - 27, 7.5, 'F2', INK, 'right');

    // ASSEMBLE BINARY PDF 1.4 WITH EXACT BYTE OFFSETS
    const encoder = new TextEncoder();
    const contentBytes = encoder.encode(ops.join('\n'));
    const hasLogo = Boolean(input.logoJpeg && input.logoJpeg.bytes.byteLength > 0);

    const chunks: Uint8Array[] = [];
    const offsets: number[] = [0];
    let byteCursor = 0;

    const pushStr = (s: string) => {
        const b = encoder.encode(s);
        chunks.push(b);
        byteCursor += b.byteLength;
    };

    const pushBytes = (b: Uint8Array) => {
        chunks.push(b);
        byteCursor += b.byteLength;
    };

    const beginObj = (id: number) => {
        offsets[id] = byteCursor;
        pushStr(`${id} 0 obj\n`);
    };

    const endObj = () => {
        pushStr('\nendobj\n');
    };

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // 1: Catalog
    beginObj(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>');
    endObj();

    // 2: Pages
    beginObj(2);
    pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    endObj();

    // 3: Page
    const xObjectDict = hasLogo ? ' /XObject << /Im1 8 0 R >>' : '';
    beginObj(3);
    pushStr(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >>${xObjectDict} >> /Contents 7 0 R >>`
    );
    endObj();

    // 4, 5, 6: Standard Type1 Fonts
    beginObj(4);
    pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    endObj();

    beginObj(5);
    pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    endObj();

    beginObj(6);
    pushStr('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
    endObj();

    // 7: Page Content Stream
    beginObj(7);
    pushStr(`<< /Length ${contentBytes.byteLength} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream');
    endObj();

    // 8: Optional Embedded Logo JPEG XObject
    if (hasLogo && input.logoJpeg) {
        beginObj(8);
        pushStr(
            `<< /Type /XObject /Subtype /Image /Width ${input.logoJpeg.width} /Height ${input.logoJpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.logoJpeg.bytes.byteLength} >>\nstream\n`
        );
        pushBytes(input.logoJpeg.bytes);
        pushStr('\nendstream');
        endObj();
    }

    const totalObjs = hasLogo ? 9 : 8;
    const xrefOffset = byteCursor;
    pushStr(`xref\n0 ${totalObjs}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < totalObjs; i++) {
        const off = String(offsets[i] ?? 0).padStart(10, '0');
        pushStr(`${off} 00000 n \n`);
    }

    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    const out = new Uint8Array(byteCursor);
    let pos = 0;
    for (const chunk of chunks) {
        out.set(chunk, pos);
        pos += chunk.byteLength;
    }
    return out;
}


export interface EscPosReceiptInput {
    restaurantName: string;
    branchName: string;
    branchAddress: string;
    gstin: string | null;
    invoiceNumber: string;
    tableLabel: string;
    cashierName: string;
    issuedAtIso: string;
    items: GstInvoiceLineItem[];
    subtotalPaise: Paise;
    discountPaise: Paise;
    serviceChargePaise: Paise;
    cgstPaise: Paise;
    sgstPaise: Paise;
    grandTotalPaise: Paise;
    paymentMethodLabel: string;
    openCashDrawer?: boolean | undefined;
}

export function buildEscPosReceiptBytes(input: EscPosReceiptInput): Uint8Array {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];

    const pushBytes = (...bytes: number[]) => {
        parts.push(new Uint8Array(bytes));
    };

    const pushLine = (text: string) => {
        parts.push(encoder.encode(`${text}\n`));
    };

    const divider = '------------------------------------------------';

    // Initialize ESC/POS printer
    pushBytes(0x1b, 0x40);
    // Center align + Bold header
    pushBytes(0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01);
    pushLine(input.restaurantName.toUpperCase());
    pushBytes(0x1b, 0x45, 0x00);
    pushLine(input.branchName);
    pushLine(input.branchAddress);
    if (input.gstin) {
        pushLine(`GSTIN: ${input.gstin}`);
    }
    pushLine(divider);

    // Left align metadata
    pushBytes(0x1b, 0x61, 0x00);
    pushLine(`Invoice : ${input.invoiceNumber}`);
    pushLine(`Table   : ${input.tableLabel}`);
    pushLine(`Date    : ${input.issuedAtIso}`);
    pushLine(`Cashier : ${input.cashierName}`);
    pushLine(divider);

    for (const item of input.items) {
        const amt = (Number(item.lineTotalPaise || 0) / 100).toFixed(2);
        pushLine(`${item.quantity} x ${item.name}`);
        pushLine(`    INR ${amt}`);
    }

    pushLine(divider);
    pushLine(`Subtotal       : INR ${(Number(input.subtotalPaise || 0) / 100).toFixed(2)}`);
    if (Number(input.discountPaise || 0) > 0) {
        pushLine(`Discount       : -INR ${(Number(input.discountPaise) / 100).toFixed(2)}`);
    }
    if (Number(input.serviceChargePaise || 0) > 0) {
        pushLine(`Service Charge : INR ${(Number(input.serviceChargePaise) / 100).toFixed(2)}`);
    }
    pushLine(`CGST           : INR ${(Number(input.cgstPaise || 0) / 100).toFixed(2)}`);
    pushLine(`SGST           : INR ${(Number(input.sgstPaise || 0) / 100).toFixed(2)}`);
    pushLine(divider);

    pushBytes(0x1b, 0x45, 0x01);
    pushLine(`GRAND TOTAL    : INR ${(Number(input.grandTotalPaise || 0) / 100).toFixed(2)}`);
    pushLine(`PAYMENT MODE   : ${input.paymentMethodLabel}`);
    pushBytes(0x1b, 0x45, 0x00);
    pushLine(divider);

    pushBytes(0x1b, 0x61, 0x01);
    pushLine('Thank you for dining with us!');
    pushLine('\n\n');

    // Feed & partial paper cut
    pushBytes(0x1d, 0x56, 0x42, 0x00);

    // Optional RJ11 Cash Drawer Kick pulse
    if (input.openCashDrawer) {
        pushBytes(0x1b, 0x70, 0x00, 0x19, 0xfa);
    }

    const totalLen = parts.reduce((sum, p) => sum + p.byteLength, 0);
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const p of parts) {
        out.set(p, offset);
        offset += p.byteLength;
    }
    return out;
}
