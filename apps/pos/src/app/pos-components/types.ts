import type { Paise, TableStatus, UUID } from '@restaurant-os/types';

export type PosChannel = 'pos_dine_in' | 'pos_takeaway' | 'delivery';

export interface PosTableNode {
    id: UUID;
    tableNumber: string;
    floorZone: string;
    capacity: number;
    status: TableStatus;
    activeSessionId: UUID | null;
    runningTotalPaise: Paise;
}

export interface PosMenuDish {
    id: UUID;
    categoryId: UUID;
    categoryName: string;
    nameEn: string;
    basePricePaise: Paise;
    taxRateBps: number;
    isAvailable: boolean;
}

export interface SessionOrderItem {
    menuItemId: string;
    name: string;
    quantity: number;
    lineTotalPaise: Paise;
}

export interface PrintableBillSnapshot {
    tableId: UUID | undefined;
    invoiceNumber: string;
    tableLabel: string;
    issuedAtIso: string;
    items: Array<{ name: string; quantity: number; lineTotalPaise: Paise }>;
    subtotalPaise: Paise;
    discountPaise: Paise;
    serviceChargePaise: Paise;
    cgstPaise: Paise;
    sgstPaise: Paise;
    grandTotalPaise: Paise;
    paymentMethodLabel: string;
}

export interface UpiQrModalState {
    qrId?: string;
    qrImageUrl?: string;
    upiUri: string;
    upiId: string;
    amountRupees: string;
    tableLabel: string;
    pendingSnapshot: PrintableBillSnapshot;
    payAmount: Paise;
}

export interface CustomerEbillQrState {
    invoiceNumber: string;
    ebillUrl: string;
    amountRupees: string;
    note?: string;
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
    return new Promise((resolve) => {
        if (typeof window === 'undefined') {
            resolve(false);
            return;
        }
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export function getWhatsAppBotUrl(): string {
    return ((process.env.NEXT_PUBLIC_WHATSAPP_BOT_URL || 'https://restaurant-os-whatsapp-bot.onrender.com'))
        .trim()
        .replace(/\/+$/, '');
}
