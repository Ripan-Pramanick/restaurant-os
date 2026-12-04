'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

import { createSupabaseBrowserClient } from '@restaurant-os/database';
import { calculateEqualSplitSharesPaise } from '@restaurant-os/payment-engine/billing-math';
import { buildEscPosReceiptBytes, buildGstInvoicePdfBytes } from '@restaurant-os/printer';
import {
    formatINR,
    rupeesToPaise,
    toPaise,
    type OrderChannel,
    type Paise,
    type PaymentMethod,
    type UUID,
} from '@restaurant-os/types';
import { bytesToBase64, encodeBillToZeroDbUrl } from '@/lib/ebill-qr';
import {
    enqueueOfflineMutation,
    listOfflineMutations,
    removeOfflineMutation,
} from '@/lib/offline-queue/indexeddb-queue';
import {
    closeCashDrawerShiftAction,
    generateAndPayBillAction,
    mergeTransferTablesAction,
    submitPosOrderAction,
} from './actions';
import { PosBillSidebar } from './pos-components/PosBillSidebar';
import { PosMenuPane } from './pos-components/PosMenuPane';
import { PosModals } from './pos-components/PosModals';
import {
    getWhatsAppBotUrl,
    loadRazorpayCheckoutScript,
    type CustomerEbillQrState,
    type PosChannel,
    type PosMenuDish,
    type PosTableNode,
    type PrintableBillSnapshot,
    type SessionOrderItem,
    type UpiQrModalState,
} from './pos-components/types';

export type { PosMenuDish, PosTableNode };

declare global {
    interface Window {
        Razorpay?: new (options: Record<string, unknown>) => {
            open: () => void;
            on: (event: string, handler: (response: unknown) => void) => void;
        };
    }
}

function preloadLogoAsJpeg(src: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
    return new Promise((resolve) => {
        if (typeof window === 'undefined') {
            resolve(null);
            return;
        }
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const size = 160;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(null);
                    return;
                }
                ctx.fillStyle = '#141418';
                ctx.beginPath();
                ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.save();
                ctx.beginPath();
                ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(img, 8, 8, size - 16, size - 16);
                ctx.restore();

                const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
                const base64 = dataUrl.split(',')[1] ?? '';
                const bin = atob(base64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) {
                    bytes[i] = bin.charCodeAt(i);
                }
                resolve({ bytes, width: size, height: size });
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

export function PosTerminalClient({
    branchId,
    tenantName,
    gstin,
    branchName,
    branchAddress,
    cashierEmail,
    tables,
    categories,
    dishes,
}: {
    branchId: UUID;
    tenantName: string;
    gstin: string | null;
    branchName: string;
    branchAddress: string;
    cashierEmail: string;
    tables: PosTableNode[];
    categories: Array<{ id: UUID; nameEn: string }>;
    dishes: PosMenuDish[];
}) {
    const router = useRouter();
    const [channel, setChannel] = React.useState<PosChannel>('pos_dine_in');
    const [selectedTableId, setSelectedTableId] = React.useState<UUID | undefined>(tables[0]?.id);
    const [selectedCategory, setSelectedCategory] = React.useState<UUID | 'all'>('all');
    const [searchQuery, setSearchQuery] = React.useState('');

    const [cart, setCart] = React.useState<
        Array<{ dish: PosMenuDish; quantity: number; notes: string }>
    >([]);
    const [lastSettledInvoice, setLastSettledInvoice] =
        React.useState<PrintableBillSnapshot | null>(null);
    const [sessionItems, setSessionItems] = React.useState<SessionOrderItem[]>([]);
    const [sessionTotals, setSessionTotals] = React.useState<{
        subtotalPaise: number;
        taxPaise: number;
        discountPaise: number;
    }>({ subtotalPaise: 0, taxPaise: 0, discountPaise: 0 });

    const [upiQrModal, setUpiQrModal] = React.useState<UpiQrModalState | null>(null);
    const [customerWhatsapp, setCustomerWhatsapp] = React.useState('');
    const [customerEbillQrModal, setCustomerEbillQrModal] =
        React.useState<CustomerEbillQrState | null>(null);

    const [waConnected, setWaConnected] = React.useState(false);
    const [showWaLinkModal, setShowWaLinkModal] = React.useState(false);
    const [waLinkQrDataUrl, setWaLinkQrDataUrl] = React.useState<string | null>(null);
    const [waStatusText, setWaStatusText] = React.useState('Connecting to WhatsApp Bot (Render wake-up takes ~30s)...');

    const [isPriority, setIsPriority] = React.useState(false);
    const [discountRupees, setDiscountRupees] = React.useState('0');
    const [splitWays, setSplitWays] = React.useState(1);
    const [paymentMethod, setPaymentMethod] = React.useState<Exclude<PaymentMethod, 'split'>>('upi');
    const [tenderedRupees, setTenderedRupees] = React.useState('');

    const [isOnline, setIsOnline] = React.useState(true);
    const [queuedCount, setQueuedCount] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const [feedback, setFeedback] = React.useState<string | null>(null);
    const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

    const [showMergeModal, setShowMergeModal] = React.useState(false);
    const [mergeTargetTableId, setMergeTargetTableId] = React.useState<UUID | undefined>(undefined);
    const [mergeMode, setMergeMode] = React.useState<'transfer' | 'merge'>('transfer');

    const [showDrawerModal, setShowDrawerModal] = React.useState(false);
    const [floatRupees, setFloatRupees] = React.useState('5000');
    const [countedRupees, setCountedRupees] = React.useState('5000');

    const searchInputRef = React.useRef<HTMLInputElement>(null);
    const logoJpegRef = React.useRef<{ bytes: Uint8Array; width: number; height: number } | null>(null);

    React.useEffect(() => {
        void preloadLogoAsJpeg('/logo.webp').then((res) => {
            logoJpegRef.current = res;
        });
    }, []);

    // Check WhatsApp bot connection status on mount
    React.useEffect(() => {
        let active = true;
        const botUrl = getWhatsAppBotUrl();

        async function checkHealth() {
            try {
                const res = await fetch(`${botUrl}/health`, { cache: 'no-store' });
                if (!res.ok || !active) return;
                const data = (await res.json()) as { ready?: boolean; connected?: boolean };
                if (active) setWaConnected(Boolean(data.ready || data.connected));
            } catch {
                if (active) setWaConnected(false);
            }
        }

        void checkHealth();
        return () => {
            active = false;
        };
    }, []);

    // Poll WhatsApp QR when Link Modal is open
    React.useEffect(() => {
        if (!showWaLinkModal) return;
        let cancelled = false;
        const botUrl = getWhatsAppBotUrl();

        async function pollWaQr() {
            try {
                const res = await fetch(`${botUrl}/status`, { cache: 'no-store' });
                if (!res.ok || cancelled) return;
                const data = (await res.json()) as { ready?: boolean; connected?: boolean; status?: string; qrDataUrl?: string | null; qr?: string | null; qrCode?: string | null; };

                if (cancelled) return;
                if (data.ready || data.connected || data.status === 'connected') {
                    setWaConnected(true);
                    setWaLinkQrDataUrl(null);
                    setShowWaLinkModal(false);
                    setFeedback('WhatsApp linked successfully! Customer bills will now auto-send.');
                } else if ((data.qrDataUrl || data.qr || data.qrCode)) {
                    setWaConnected(false);
                    setWaLinkQrDataUrl(data.qrDataUrl || data.qr || data.qrCode || null);
                    setWaStatusText('Phone-e WhatsApp -> Linked Devices diye QR scan korun');
                } else {
                    setWaStatusText('Generating WhatsApp QR... 3 second opekkha korun');
                }
            } catch {
                if (!cancelled) {
                    setWaStatusText('WhatsApp Bot server offline. Render/Local service chalu ache kina dekhun.');
                }
            }
        }

        void pollWaQr();
        const timer = setInterval(() => {
            void pollWaQr();
        }, 3000);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [showWaLinkModal]);

    const flushOfflineQueue = React.useCallback(async () => {
        try {
            const pending = await listOfflineMutations();
            setQueuedCount(pending.length);
            if (!navigator.onLine || pending.length === 0) return;

            for (const item of pending) {
                if (item.kind === 'pos_order') {
                    const res = await submitPosOrderAction(
                        item.payload as Parameters<typeof submitPosOrderAction>[0]
                    );
                    if (res.ok) {
                        await removeOfflineMutation(item.id);
                    }
                }
            }
            const remaining = await listOfflineMutations();
            setQueuedCount(remaining.length);
            if (remaining.length === 0) {
                setFeedback('Offline POS queue synchronized with server.');
            }
        } catch {
            // IndexedDB unavailable in restricted mode
        }
    }, []);

    React.useEffect(() => {
        setIsOnline(navigator.onLine);
        void flushOfflineQueue();

        const handleOnline = () => {
            setIsOnline(true);
            void flushOfflineQueue();
        };
        const handleOffline = () => setIsOnline(false);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [flushOfflineQueue]);

    React.useEffect(() => {
        const supabase = createSupabaseBrowserClient();
        let refreshTimer: ReturnType<typeof setTimeout> | null = null;

        const scheduleRefresh = () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => {
                router.refresh();
            }, 300);
        };

        const rtChannel = supabase
            .channel(`pos-branch-${branchId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'orders', filter: `branch_id=eq.${branchId}` },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'restaurant_tables', filter: `branch_id=eq.${branchId}` },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'table_sessions', filter: `branch_id=eq.${branchId}` },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'menu_items' },
                scheduleRefresh
            )
            .subscribe();

        return () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            void supabase.removeChannel(rtChannel);
        };
    }, [branchId, router]);

    React.useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'F1') {
                e.preventDefault();
                searchInputRef.current?.focus();
            } else if (e.key === 'F2') {
                e.preventDefault();
                setChannel('pos_dine_in');
            } else if (e.key === 'F3') {
                e.preventDefault();
                setChannel('pos_takeaway');
            } else if (e.key === 'F4') {
                e.preventDefault();
                setChannel('delivery');
            } else if (e.key === 'Escape') {
                setShowMergeModal(false);
                setShowDrawerModal(false);
                setUpiQrModal(null);
                setCustomerEbillQrModal(null);
                setShowWaLinkModal(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const selectedTable = tables.find((t) => t.id === selectedTableId);
    const settledCutoffBySessionRef = React.useRef<Record<string, string>>({});

    const loadActiveSessionItems = React.useCallback(
        async (sessionId: UUID | null | undefined) => {
            if (!sessionId) {
                setSessionItems([]);
                setSessionTotals({ subtotalPaise: 0, taxPaise: 0, discountPaise: 0 });
                return;
            }
            try {
                const supabase = createSupabaseBrowserClient();
                const { data: ordersData } = await supabase
                    .from('orders')
                    .select('id, subtotal_paise, tax_paise, discount_paise, status, created_at')
                    .eq('table_session_id', sessionId)
                    .neq('status', 'cancelled')
                    .neq('status', 'completed');

                let latestPaidIso = settledCutoffBySessionRef.current[sessionId] ?? '';
                try {
                    const { data: paidInvoices } = await supabase
                        .from('invoices')
                        .select('created_at')
                        .eq('table_session_id', sessionId)
                        .eq('payment_status', 'paid')
                        .order('created_at', { ascending: false })
                        .limit(1);
                    const dbPaidIso = String(
                        (paidInvoices?.[0] as Record<string, unknown> | undefined)?.created_at ?? ''
                    );
                    if (dbPaidIso && dbPaidIso > latestPaidIso) {
                        latestPaidIso = dbPaidIso;
                    }
                } catch {
                    // Ignore if invoices query is restricted
                }

                const activeOrders = ((ordersData ?? []) as Array<Record<string, unknown>>).filter(
                    (ord) => {
                        const createdAt = String(ord.created_at ?? '');
                        if (latestPaidIso && createdAt && createdAt <= latestPaidIso) {
                            return false;
                        }
                        return true;
                    }
                );

                if (activeOrders.length === 0) {
                    setSessionItems([]);
                    setSessionTotals({ subtotalPaise: 0, taxPaise: 0, discountPaise: 0 });
                    return;
                }

                let subSum = 0;
                let taxSum = 0;
                let discSum = 0;
                const orderIds: string[] = [];

                for (const ord of activeOrders) {
                    if (typeof ord.id === 'string') orderIds.push(ord.id);
                    subSum += Number(ord.subtotal_paise ?? 0);
                    taxSum += Number(ord.tax_paise ?? 0);
                    discSum += Number(ord.discount_paise ?? 0);
                }

                const { data: rawItems } = await supabase
                    .from('order_items')
                    .select('*')
                    .in('order_id', orderIds);

                const grouped = new Map<string, SessionOrderItem>();
                for (const row of (rawItems ?? []) as Array<Record<string, unknown>>) {
                    const menuId = String(row.menu_item_id ?? row.id ?? Math.random());
                    const matchedDish = dishes.find((d) => d.id === menuId);
                    const dishName =
                        matchedDish?.nameEn ??
                        String(row.item_name ?? row.name_en ?? 'Menu Item');
                    const qty = Math.max(1, Number(row.quantity ?? 1));
                    const unitPaise = Number(
                        row.unit_price_paise ?? matchedDish?.basePricePaise ?? 0
                    );
                    const linePaise = Number(
                        row.total_price_paise ?? row.line_total_paise ?? unitPaise * qty
                    );

                    const existing = grouped.get(menuId);
                    if (existing) {
                        existing.quantity += qty;
                        existing.lineTotalPaise = toPaise(existing.lineTotalPaise + linePaise);
                    } else {
                        grouped.set(menuId, {
                            menuItemId: menuId,
                            name: dishName,
                            quantity: qty,
                            lineTotalPaise: toPaise(linePaise),
                        });
                    }
                }

                setSessionItems(Array.from(grouped.values()));
                setSessionTotals({
                    subtotalPaise: subSum,
                    taxPaise: taxSum,
                    discountPaise: discSum,
                });
            } catch {
                // Keep fallback if offline
            }
        },
        [dishes]
    );

    React.useEffect(() => {
        if (channel !== 'pos_dine_in') {
            setSessionItems([]);
            setSessionTotals({ subtotalPaise: 0, taxPaise: 0, discountPaise: 0 });
            return;
        }
        void loadActiveSessionItems(selectedTable?.activeSessionId);
    }, [
        channel,
        selectedTable?.activeSessionId,
        selectedTable?.runningTotalPaise,
        loadActiveSessionItems,
    ]);

    const filteredDishes = React.useMemo(() => {
        return dishes.filter((d) => {
            if (selectedCategory !== 'all' && d.categoryId !== selectedCategory) return false;
            if (searchQuery.trim().length > 0) {
                return d.nameEn.toLowerCase().includes(searchQuery.toLowerCase());
            }
            return true;
        });
    }, [dishes, selectedCategory, searchQuery]);

    function addDish(dish: PosMenuDish) {
        if (!dish.isAvailable) return;
        setLastSettledInvoice(null);
        setCart((prev) => {
            const existing = prev.find((l) => l.dish.id === dish.id);
            if (existing) {
                return prev.map((l) =>
                    l.dish.id === dish.id ? { ...l, quantity: l.quantity + 1 } : l
                );
            }
            return [...prev, { dish, quantity: 1, notes: '' }];
        });
    }

    function updateQty(dishId: UUID, delta: number) {
        setLastSettledInvoice(null);
        setCart((prev) =>
            prev
                .map((l) => (l.dish.id === dishId ? { ...l, quantity: l.quantity + delta } : l))
                .filter((l) => l.quantity > 0)
        );
    }

    const cartSubtotalPaise = cart.reduce(
        (sum, line) => sum + line.dish.basePricePaise * line.quantity,
        0
    );
    const cartTaxPaise = cart.reduce(
        (sum, line) =>
            sum +
            Math.round((line.dish.basePricePaise * line.quantity * line.dish.taxRateBps) / 10000),
        0
    );
    const discountPaise = Math.min(
        cartSubtotalPaise,
        rupeesToPaise(Math.max(0, Number(discountRupees) || 0))
    );
    const cartTotalPaise = Math.max(0, cartSubtotalPaise - discountPaise + cartTaxPaise);

    const activeSessionRunningPaise =
        channel === 'pos_dine_in' ? (selectedTable?.runningTotalPaise ?? 0) : 0;
    const combinedBillPaise = toPaise(activeSessionRunningPaise + cartTotalPaise);
    const splitShares = calculateEqualSplitSharesPaise(combinedBillPaise, splitWays);

    function buildCurrentSnapshot(invoiceNumberOverride?: string): PrintableBillSnapshot {
        const tableLabel =
            channel === 'pos_dine_in' && selectedTable
                ? `Table ${selectedTable.tableNumber}`
                : channel.toUpperCase();

        const hasUnpaidRunningSession =
            channel === 'pos_dine_in' && activeSessionRunningPaise > 0;

        const previousItems = hasUnpaidRunningSession
            ? sessionItems.map((si) => ({
                  name: si.name,
                  quantity: si.quantity,
                  lineTotalPaise: si.lineTotalPaise,
              }))
            : [];

        if (cart.length > 0) {
            const newCartItems = cart.map((c) => ({
                name: c.dish.nameEn,
                quantity: c.quantity,
                lineTotalPaise: toPaise(c.dish.basePricePaise * c.quantity),
            }));

            const items = [...previousItems, ...newCartItems];
            if (items.length === 0 && hasUnpaidRunningSession) {
                items.push({
                    name: 'Table Order Items',
                    quantity: 1,
                    lineTotalPaise: toPaise(activeSessionRunningPaise),
                });
            }

            const prevSub = hasUnpaidRunningSession
                ? sessionItems.length > 0
                    ? sessionTotals.subtotalPaise
                    : activeSessionRunningPaise
                : 0;
            const prevTax =
                hasUnpaidRunningSession && sessionItems.length > 0 ? sessionTotals.taxPaise : 0;
            const prevDisc =
                hasUnpaidRunningSession && sessionItems.length > 0 ? sessionTotals.discountPaise : 0;

            const totalSub = prevSub + cartSubtotalPaise;
            const totalTax = prevTax + cartTaxPaise;
            const totalDisc = prevDisc + discountPaise;
            const halfTax = Math.floor(totalTax / 2);

            return {
                tableId: selectedTableId,
                invoiceNumber: invoiceNumberOverride ?? `INV-${Date.now().toString().slice(-6)}`,
                tableLabel,
                issuedAtIso: new Date().toISOString(),
                items,
                subtotalPaise: toPaise(totalSub),
                discountPaise: toPaise(totalDisc),
                serviceChargePaise: toPaise(0),
                cgstPaise: toPaise(halfTax),
                sgstPaise: toPaise(totalTax - halfTax),
                grandTotalPaise: combinedBillPaise,
                paymentMethodLabel: paymentMethod.toUpperCase(),
            };
        }

        if (lastSettledInvoice && lastSettledInvoice.tableId === selectedTableId) {
            return invoiceNumberOverride
                ? { ...lastSettledInvoice, invoiceNumber: invoiceNumberOverride }
                : lastSettledInvoice;
        }

        const prevSub =
            sessionItems.length > 0 ? sessionTotals.subtotalPaise : activeSessionRunningPaise;
        const prevTax = sessionItems.length > 0 ? sessionTotals.taxPaise : 0;
        const prevDisc = sessionItems.length > 0 ? sessionTotals.discountPaise : 0;
        const halfPrevTax = Math.floor(prevTax / 2);

        return {
            tableId: selectedTableId,
            invoiceNumber: invoiceNumberOverride ?? `INV-${Date.now().toString().slice(-6)}`,
            tableLabel,
            issuedAtIso: new Date().toISOString(),
            items:
                previousItems.length > 0
                    ? previousItems
                    : activeSessionRunningPaise > 0
                      ? [
                            {
                                name: 'Table Order Items',
                                quantity: 1,
                                lineTotalPaise: toPaise(activeSessionRunningPaise),
                            },
                        ]
                      : [],
            subtotalPaise: toPaise(prevSub),
            discountPaise: toPaise(prevDisc),
            serviceChargePaise: toPaise(0),
            cgstPaise: toPaise(halfPrevTax),
            sgstPaise: toPaise(prevTax - halfPrevTax),
            grandTotalPaise: toPaise(activeSessionRunningPaise),
            paymentMethodLabel: paymentMethod.toUpperCase(),
        };
    }

    function buildPdfFromSnapshot(bill: PrintableBillSnapshot): Uint8Array {
        return new Uint8Array(
            buildGstInvoicePdfBytes({
                restaurantName: tenantName,
                branchName,
                branchAddress,
                gstin,
                invoiceNumber: bill.invoiceNumber,
                tableLabel: bill.tableLabel,
                cashierName: cashierEmail,
                issuedAtIso: bill.issuedAtIso,
                items: bill.items,
                subtotalPaise: bill.subtotalPaise,
                discountPaise: bill.discountPaise,
                serviceChargePaise: bill.serviceChargePaise,
                cgstPaise: bill.cgstPaise,
                sgstPaise: bill.sgstPaise,
                grandTotalPaise: bill.grandTotalPaise,
                paymentMethodLabel: bill.paymentMethodLabel,
                ...(logoJpegRef.current ? { logoJpeg: logoJpegRef.current } : {}),
            })
        );
    }

    async function handleSendToKitchen() {
        if (cart.length === 0 || busy) return;
        if (channel === 'pos_dine_in' && !selectedTableId) {
            setErrorMsg('Select a dining table first.');
            return;
        }

        setErrorMsg(null);
        setFeedback(null);
        setBusy(true);

        const idempotencyKey = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const payload = {
            idempotencyKey,
            channel: channel as OrderChannel,
            ...(channel === 'pos_dine_in' && selectedTableId ? { tableId: selectedTableId } : {}),
            items: cart.map((l) => ({
                menuItemId: l.dish.id,
                quantity: l.quantity,
                ...(l.notes ? { specialInstructions: l.notes } : {}),
            })),
            discountPaise,
            isPriority,
        };

        if (!navigator.onLine) {
            await enqueueOfflineMutation({
                id: idempotencyKey,
                kind: 'pos_order',
                idempotencyKey,
                payload,
                createdAt: new Date().toISOString(),
                attempts: 0,
            });
            setQueuedCount((c) => c + 1);
            setCart([]);
            setBusy(false);
            setFeedback('Offline mode: Order safely queued in IndexedDB and will sync automatically.');
            return;
        }

        const res = await submitPosOrderAction(payload);
        setBusy(false);
        if (!res.ok || !res.data) {
            setErrorMsg(res.error ?? 'Failed to send POS order.');
            return;
        }

        setCart([]);
        setIsPriority(false);
        setFeedback(`Order ${res.data.order_number} dispatched to Kitchen Display.`);
        void loadActiveSessionItems(res.data.table_session_id ?? selectedTable?.activeSessionId);
        router.refresh();
    }

    async function completeDatabaseSettlement(
        pendingSnapshot: PrintableBillSnapshot,
        payAmount: Paise,
        paymentIdempotencyKey: string,
        methodOverride?: Exclude<PaymentMethod, 'split'>
    ) {
        const effectiveMethod = methodOverride ?? paymentMethod;
        let sessionIdToBill = selectedTable?.activeSessionId ?? undefined;
        let standaloneOrderId: UUID | undefined;

        if (cart.length > 0) {
            const orderKey = `pos-settle-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const orderRes = await submitPosOrderAction({
                idempotencyKey: orderKey,
                channel,
                ...(channel === 'pos_dine_in' && selectedTableId ? { tableId: selectedTableId } : {}),
                items: cart.map((l) => ({
                    menuItemId: l.dish.id,
                    quantity: l.quantity,
                })),
                discountPaise,
                isPriority,
            });

            if (!orderRes.ok || !orderRes.data) {
                setBusy(false);
                setErrorMsg(orderRes.error ?? 'Could not commit order items before billing.');
                return;
            }

            sessionIdToBill = orderRes.data.table_session_id ?? undefined;
            standaloneOrderId = orderRes.data.order_id;
            setCart([]);
        }

        const tendered =
            effectiveMethod === 'cash' && tenderedRupees
                ? rupeesToPaise(Number(tenderedRupees))
                : undefined;

        const settleRes = await generateAndPayBillAction({
            ...(sessionIdToBill ? { tableSessionId: sessionIdToBill } : {}),
            ...(!sessionIdToBill && standaloneOrderId ? { orderId: standaloneOrderId } : {}),
            extraDiscountPaise: discountPaise,
            tipPaise: 0,
            paymentIdempotencyKey,
            method: effectiveMethod,
            amountPaise: payAmount,
            ...(tendered !== undefined ? { tenderedPaise: tendered } : {}),
        });

        setBusy(false);
        if (!settleRes.ok || !settleRes.data) {
            setErrorMsg(settleRes.error ?? 'Failed to settle bill.');
            return;
        }

        const settledSnapshot: PrintableBillSnapshot = {
            ...pendingSnapshot,
            invoiceNumber: settleRes.data.invoice_number,
            paymentMethodLabel: effectiveMethod.toUpperCase(),
        };
        setLastSettledInvoice(settledSnapshot);
        if (sessionIdToBill) {
            settledCutoffBySessionRef.current[sessionIdToBill] = new Date().toISOString();
        }
        setSessionItems([]);
        setSessionTotals({ subtotalPaise: 0, taxPaise: 0, discountPaise: 0 });

        const changeNote =
            settleRes.data.change_returned_paise > 0
                ? ` • Return Change: ${formatINR(settleRes.data.change_returned_paise)}`
                : '';

        setFeedback(
            `Invoice ${settledSnapshot.invoiceNumber} (${settleRes.data.payment_status.toUpperCase()})${changeNote}`
        );

        const ebillUrl = encodeBillToZeroDbUrl({
            r: tenantName,
            b: branchName,
            g: gstin,
            i: settledSnapshot.invoiceNumber,
            t: settledSnapshot.tableLabel,
            dt: settledSnapshot.issuedAtIso,
            pm: settledSnapshot.paymentMethodLabel,
            it: settledSnapshot.items.map((item) => [item.name, item.quantity, item.lineTotalPaise]),
            sub: settledSnapshot.subtotalPaise,
            dis: settledSnapshot.discountPaise,
            tax: settledSnapshot.cgstPaise + settledSnapshot.sgstPaise,
            tot: settledSnapshot.grandTotalPaise,
        });

        const cleanPhone = customerWhatsapp.replace(/\D/g, '');
        if (cleanPhone.length >= 10) {
            const pdfBytes = buildPdfFromSnapshot(settledSnapshot);
            const botUrl = getWhatsAppBotUrl();

            void fetch(`${botUrl}/send-bill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: cleanPhone,
                    invoiceNumber: settledSnapshot.invoiceNumber,
                    restaurantName: tenantName,
                    branchName,
                    tableLabel: settledSnapshot.tableLabel,
                    items: settledSnapshot.items,
                    subtotal: settledSnapshot.subtotalPaise,
                    discount: settledSnapshot.discountPaise,
                    tax: settledSnapshot.cgstPaise + settledSnapshot.sgstPaise,
                    grandTotal: settledSnapshot.grandTotalPaise,
                    paymentMethod: settledSnapshot.paymentMethodLabel,
                    pdfBase64: bytesToBase64(pdfBytes),
                }),
            })
                .then((res) => {
                    if (res.ok) {
                        setWaConnected(true);
                        setFeedback(
                            `Invoice ${settledSnapshot.invoiceNumber} PAID • WhatsApp e-Bill sent to ${cleanPhone}`
                        );
                    } else {
                        setCustomerEbillQrModal({
                            invoiceNumber: settledSnapshot.invoiceNumber,
                            ebillUrl,
                            amountRupees: (settledSnapshot.grandTotalPaise / 100).toFixed(2),
                            note: 'WhatsApp linked na thakay Zero-DB QR e-Bill dekhano hocche',
                        });
                    }
                })
                .catch(() => {
                    setCustomerEbillQrModal({
                        invoiceNumber: settledSnapshot.invoiceNumber,
                        ebillUrl,
                        amountRupees: (settledSnapshot.grandTotalPaise / 100).toFixed(2),
                        note: 'WhatsApp service offline thakay Zero-DB QR e-Bill dekhano hocche',
                    });
                });

            setCustomerWhatsapp('');
        } else {
            setCustomerEbillQrModal({
                invoiceNumber: settledSnapshot.invoiceNumber,
                ebillUrl,
                amountRupees: (settledSnapshot.grandTotalPaise / 100).toFixed(2),
            });
        }

        router.refresh();
    }

    const completeSettlementRef = React.useRef(completeDatabaseSettlement);
    completeSettlementRef.current = completeDatabaseSettlement;

    // Auto-poll Razorpay Dynamic UPI QR status every 3s
    React.useEffect(() => {
        const qrId = upiQrModal?.qrId;
        if (!qrId) return;

        let cancelled = false;
        const modalSnapshot = upiQrModal;

        const interval = setInterval(async () => {
            try {
                const res = await fetch(
                    `/api/razorpay/qr-status?qrId=${encodeURIComponent(qrId)}`,
                    { cache: 'no-store' }
                );
                if (!res.ok || cancelled) return;

                const data = (await res.json()) as {
                    paid?: boolean;
                    paymentId?: string;
                };

                if (data.paid && !cancelled) {
                    cancelled = true;
                    clearInterval(interval);
                    setUpiQrModal(null);
                    setBusy(true);
                    const paymentRef = data.paymentId ?? `rzp-qr-${qrId}-${Date.now()}`;
                    await completeSettlementRef.current(
                        modalSnapshot.pendingSnapshot,
                        modalSnapshot.payAmount,
                        paymentRef,
                        'upi'
                    );
                }
            } catch {
                // Retry on next tick
            }
        }, 3000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [upiQrModal]);

    async function handleSettleBill() {
        if (busy) return;
        setErrorMsg(null);
        setFeedback(null);

        const payAmount = splitShares[0] ?? combinedBillPaise;
        if (payAmount <= 0) {
            setErrorMsg('No billable amount on current selection.');
            return;
        }

        const pendingSnapshot = buildCurrentSnapshot();

        if (paymentMethod === 'upi') {
            setBusy(true);
            const upiId = (
                process.env.NEXT_PUBLIC_RESTAURANT_UPI_ID ?? 'ripan.pramanik@ptyes'
            ).trim();
            const amountRupees = (payAmount / 100).toFixed(2);
            const fallbackUpiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
                tenantName
            )}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent(pendingSnapshot.tableLabel)}`;

            try {
                const qrRes = await fetch('/api/razorpay/create-qr', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        amountPaise: payAmount,
                        tableLabel: pendingSnapshot.tableLabel,
                        restaurantName: tenantName,
                    }),
                });
                const qrData = (await qrRes.json()) as {
                    qrId?: string;
                    imageUrl?: string;
                };

                setBusy(false);
                if (qrRes.ok && qrData.qrId) {
                    setUpiQrModal({
                        qrId: qrData.qrId,
                        ...(qrData.imageUrl ? { qrImageUrl: qrData.imageUrl } : {}),
                        upiUri: fallbackUpiUri,
                        upiId: 'Auto-Verifying Razorpay UPI QR',
                        amountRupees,
                        tableLabel: pendingSnapshot.tableLabel,
                        pendingSnapshot,
                        payAmount,
                    });
                    return;
                }
            } catch {
                // Fallback to direct UPI URI
            }

            setBusy(false);
            setUpiQrModal({
                upiUri: fallbackUpiUri,
                upiId,
                amountRupees,
                tableLabel: pendingSnapshot.tableLabel,
                pendingSnapshot,
                payAmount,
            });
            return;
        }

        setBusy(true);

        if (paymentMethod === 'razorpay_online') {
            const razorpayKeyId = (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? '').trim();
            if (!razorpayKeyId) {
                setBusy(false);
                setErrorMsg('NEXT_PUBLIC_RAZORPAY_KEY_ID is missing in apps/pos/.env.local.');
                return;
            }

            const sdkLoaded = await loadRazorpayCheckoutScript();
            if (!sdkLoaded || !window.Razorpay) {
                setBusy(false);
                setErrorMsg('Could not load Razorpay Checkout SDK. Check internet connection.');
                return;
            }

            try {
                const orderRes = await fetch('/api/razorpay/create-order', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        amountPaise: payAmount,
                        receipt: `pos-${Date.now()}`,
                    }),
                });
                const orderJson = (await orderRes.json()) as {
                    id?: string;
                    amount?: number;
                    currency?: string;
                    error?: string;
                };

                if (!orderRes.ok || !orderJson.id) {
                    setBusy(false);
                    setErrorMsg(orderJson.error ?? 'Failed to create Razorpay order.');
                    return;
                }

                const rzp = new window.Razorpay({
                    key: razorpayKeyId,
                    amount: orderJson.amount ?? payAmount,
                    currency: orderJson.currency ?? 'INR',
                    name: tenantName,
                    description: `${branchName} • ${pendingSnapshot.tableLabel}`,
                    order_id: orderJson.id,
                    prefill: {
                        email: cashierEmail,
                        contact: '9999999999',
                    },
                    theme: {
                        color: '#D4AF37',
                    },
                    modal: {
                        ondismiss: () => {
                            setBusy(false);
                            setErrorMsg('Razorpay payment cancelled.');
                        },
                    },
                    handler: async (response: Record<string, string>) => {
                        try {
                            const verifyRes = await fetch('/api/razorpay/verify', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(response),
                            });
                            if (!verifyRes.ok) {
                                setBusy(false);
                                setErrorMsg('Razorpay payment signature verification failed.');
                                return;
                            }
                            const paymentRef =
                                response.razorpay_payment_id ??
                                `pay-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
                            await completeDatabaseSettlement(
                                pendingSnapshot,
                                payAmount,
                                paymentRef,
                                'razorpay_online'
                            );
                        } catch {
                            setBusy(false);
                            setErrorMsg('Error verifying Razorpay payment.');
                        }
                    },
                });

                rzp.open();
            } catch {
                setBusy(false);
                setErrorMsg('Unable to connect to Razorpay order endpoint.');
            }
            return;
        }

        const paymentKey = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        await completeDatabaseSettlement(pendingSnapshot, payAmount, paymentKey, paymentMethod);
    }

    function handleDownloadPdfInvoice() {
        const bill = buildCurrentSnapshot();
        const pdfBytes = buildPdfFromSnapshot(bill);

        const pdfBuffer = new ArrayBuffer(pdfBytes.byteLength); new Uint8Array(pdfBuffer).set(pdfBytes); const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${bill.invoiceNumber}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function handleThermalPrint() {
        const bill = buildCurrentSnapshot();
        const rawBytes = buildEscPosReceiptBytes({
            restaurantName: tenantName,
            branchName,
            branchAddress,
            gstin,
            invoiceNumber: bill.invoiceNumber,
            tableLabel: bill.tableLabel,
            cashierName: cashierEmail,
            issuedAtIso: bill.issuedAtIso,
            items: bill.items,
            subtotalPaise: bill.subtotalPaise,
            discountPaise: bill.discountPaise,
            serviceChargePaise: bill.serviceChargePaise,
            cgstPaise: bill.cgstPaise,
            sgstPaise: bill.sgstPaise,
            grandTotalPaise: bill.grandTotalPaise,
            paymentMethodLabel: bill.paymentMethodLabel,
            openCashDrawer: paymentMethod === 'cash',
        });

        setFeedback(
            `ESC/POS thermal payload generated for ${bill.invoiceNumber} (${rawBytes.byteLength} bytes)${
                paymentMethod === 'cash' ? ' + RJ11 Cash Drawer Kick pulse' : ''
            }.`
        );
    }

    async function handleMergeOrTransfer(e: React.FormEvent) {
        e.preventDefault();
        if (!selectedTableId || !mergeTargetTableId) return;
        setBusy(true);
        const res = await mergeTransferTablesAction({
            sourceTableId: selectedTableId,
            targetTableId: mergeTargetTableId,
            mode: mergeMode,
        });
        setBusy(false);
        if (!res.ok || !res.data) {
            setErrorMsg(res.error ?? 'Table operation failed');
            return;
        }
        setShowMergeModal(false);
        setSelectedTableId(mergeTargetTableId);
        setFeedback(`Table ${mergeMode}d to Table ${res.data.target_table_number}.`);
    }

    async function handleDrawerSubmit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        const res = await closeCashDrawerShiftAction({
            openingFloatPaise: rupeesToPaise(Number(floatRupees) || 0),
            countedCashPaise: rupeesToPaise(Number(countedRupees) || 0),
            closingNotes: 'Shift reconciliation via POS Terminal',
        });
        setBusy(false);
        if (!res.ok || !res.data) {
            setErrorMsg(res.error ?? 'Drawer operation failed');
            return;
        }
        setShowDrawerModal(false);
        setFeedback(
            `Cash drawer updated. Variance: ${formatINR(toPaise(res.data.variancePaise))}`
        );
    }

    return (
        <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-obsidian text-white lg:h-screen lg:flex-row lg:overflow-hidden">
            <PosMenuPane
                tenantName={tenantName}
                branchName={branchName}
                cashierEmail={cashierEmail}
                channel={channel}
                onChannelChange={setChannel}
                isOnline={isOnline}
                queuedCount={queuedCount}
                waConnected={waConnected}
                onOpenWaLink={() => setShowWaLinkModal(true)}
                onOpenDrawer={() => setShowDrawerModal(true)}
                tables={tables}
                selectedTableId={selectedTableId}
                selectedTable={selectedTable}
                onSelectTable={setSelectedTableId}
                onOpenMergeModal={() => setShowMergeModal(true)}
                searchInputRef={searchInputRef}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                categories={categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                filteredDishes={filteredDishes}
                onAddDish={addDish}
            />

            <PosBillSidebar
                channel={channel}
                selectedTable={selectedTable}
                activeSessionRunningPaise={activeSessionRunningPaise}
                sessionItems={sessionItems}
                isPriority={isPriority}
                onTogglePriority={() => setIsPriority((p) => !p)}
                feedback={feedback}
                errorMsg={errorMsg}
                cart={cart}
                onUpdateQty={updateQty}
                discountRupees={discountRupees}
                onDiscountChange={setDiscountRupees}
                splitWays={splitWays}
                onSplitWaysChange={setSplitWays}
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
                tenderedRupees={tenderedRupees}
                onTenderedChange={setTenderedRupees}
                customerWhatsapp={customerWhatsapp}
                onCustomerWhatsappChange={setCustomerWhatsapp}
                cartTotalPaise={cartTotalPaise}
                combinedBillPaise={combinedBillPaise}
                splitShares={splitShares}
                busy={busy}
                onThermalPrint={handleThermalPrint}
                onDownloadPdf={handleDownloadPdfInvoice}
                onSendToKitchen={handleSendToKitchen}
                onSettleBill={handleSettleBill}
            />

            <PosModals
                tenantName={tenantName}
                busy={busy}
                tables={tables}
                selectedTable={selectedTable}
                showMergeModal={showMergeModal}
                mergeMode={mergeMode}
                mergeTargetTableId={mergeTargetTableId}
                onMergeModeChange={setMergeMode}
                onMergeTargetChange={setMergeTargetTableId}
                onMergeSubmit={handleMergeOrTransfer}
                onCloseMergeModal={() => setShowMergeModal(false)}
                showDrawerModal={showDrawerModal}
                floatRupees={floatRupees}
                countedRupees={countedRupees}
                onFloatChange={setFloatRupees}
                onCountedChange={setCountedRupees}
                onDrawerSubmit={handleDrawerSubmit}
                onCloseDrawerModal={() => setShowDrawerModal(false)}
                upiQrModal={upiQrModal}
                onConfirmManualUpi={async (modalData) => {
                    setUpiQrModal(null);
                    setBusy(true);
                    const paymentKey = `upi-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
                    await completeDatabaseSettlement(
                        modalData.pendingSnapshot,
                        modalData.payAmount,
                        paymentKey,
                        'upi'
                    );
                }}
                onCloseUpiQrModal={() => setUpiQrModal(null)}
                customerEbillQrModal={customerEbillQrModal}
                onDownloadPdf={handleDownloadPdfInvoice}
                onCloseCustomerEbillModal={() => setCustomerEbillQrModal(null)}
                showWaLinkModal={showWaLinkModal}
                waConnected={waConnected}
                waStatusText={waStatusText}
                waLinkQrDataUrl={waLinkQrDataUrl}
                onCloseWaLinkModal={() => setShowWaLinkModal(false)}
            />
        </div>
    );
}
