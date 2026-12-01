'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowRightLeft,
    Banknote,
    CheckCircle2,
    CloudOff,
    CreditCard,
    FileText,
    Flame,
    Minus,
    Plus,
    Printer,
    QrCode,
    Search,
    Split,
    Trash2,
    Vault,
    Wifi,
} from 'lucide-react';

import { createSupabaseBrowserClient } from '@restaurant-os/database';
import { buildEscPosReceiptBytes, buildGstInvoicePdfBytes } from '@restaurant-os/printer';
import {
    formatINR,
    rupeesToPaise,
    toPaise,
    type OrderChannel,
    type Paise,
    type PaymentMethod,
    type TableStatus,
    type UUID,
} from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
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

import { calculateEqualSplitSharesPaise } from '@restaurant-os/payment-engine/billing-math';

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
    const [channel, setChannel] = React.useState<'pos_dine_in' | 'pos_takeaway' | 'delivery'>('pos_dine_in');
    const [selectedTableId, setSelectedTableId] = React.useState<UUID | undefined>(tables[0]?.id);
    const [selectedCategory, setSelectedCategory] = React.useState<UUID | 'all'>('all');
    const [searchQuery, setSearchQuery] = React.useState('');

    const [cart, setCart] = React.useState<
        Array<{ dish: PosMenuDish; quantity: number; notes: string }>
    >([]);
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

    // Online/Offline detection + IndexedDB offline queue background sync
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

    // Supabase Realtime subscription for live QR orders, table status & bill updates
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
                {
                    event: '*',
                    schema: 'public',
                    table: 'orders',
                    filter: `branch_id=eq.${branchId}`,
                },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'restaurant_tables',
                    filter: `branch_id=eq.${branchId}`,
                },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'table_sessions',
                    filter: `branch_id=eq.${branchId}`,
                },
                scheduleRefresh
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'menu_items',
                },
                scheduleRefresh
            )
            .subscribe();

        return () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            void supabase.removeChannel(rtChannel);
        };
    }, [branchId, router]);

    // POS Keyboard Shortcuts (F1 Search, F2 Dine-in, F3 Takeaway, F4 Delivery, Esc Close Modals)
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
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const selectedTable = tables.find((t) => t.id === selectedTableId);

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
    }

    async function handleSettleBill() {
        if (busy) return;
        setErrorMsg(null);
        setFeedback(null);
        setBusy(true);

        let sessionIdToBill = selectedTable?.activeSessionId ?? undefined;
        let standaloneOrderId: UUID | undefined;

        // If new items are in cart, commit them first so running bill includes everything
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

        const payAmount = splitShares[0] ?? combinedBillPaise;
        if (payAmount <= 0) {
            setBusy(false);
            setErrorMsg('No billable amount on current selection.');
            return;
        }

        const tendered =
            paymentMethod === 'cash' && tenderedRupees
                ? rupeesToPaise(Number(tenderedRupees))
                : undefined;

        const settleRes = await generateAndPayBillAction({
            ...(sessionIdToBill ? { tableSessionId: sessionIdToBill } : {}),
            ...(!sessionIdToBill && standaloneOrderId ? { orderId: standaloneOrderId } : {}),
            extraDiscountPaise: discountPaise,
            tipPaise: 0,
            paymentIdempotencyKey: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            method: paymentMethod,
            amountPaise: payAmount,
            ...(tendered !== undefined ? { tenderedPaise: tendered } : {}),
        });

        setBusy(false);
        if (!settleRes.ok || !settleRes.data) {
            setErrorMsg(settleRes.error ?? 'Failed to settle bill.');
            return;
        }

        const changeNote =
            settleRes.data.change_returned_paise > 0
                ? ` • Return Change: ${formatINR(settleRes.data.change_returned_paise)}`
                : '';

        setFeedback(
            `Invoice ${settleRes.data.invoice_number} (${settleRes.data.payment_status.toUpperCase()})${changeNote}`
        );
    }

    function handleDownloadPdfInvoice() {
        const pdfBytes = buildGstInvoicePdfBytes({
            restaurantName: tenantName,
            branchName,
            branchAddress,
            gstin,
            invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
            tableLabel:
                channel === 'pos_dine_in' && selectedTable
                    ? `Table ${selectedTable.tableNumber}`
                    : channel.toUpperCase(),
            cashierName: cashierEmail,
            issuedAtIso: new Date().toISOString(),
            items: cart.map((c) => ({
                name: c.dish.nameEn,
                quantity: c.quantity,
                lineTotalPaise: toPaise(c.dish.basePricePaise * c.quantity),
            })),
            subtotalPaise: toPaise(cartSubtotalPaise),
            discountPaise: toPaise(discountPaise),
            serviceChargePaise: toPaise(0),
            cgstPaise: toPaise(Math.floor(cartTaxPaise / 2)),
            sgstPaise: toPaise(cartTaxPaise - Math.floor(cartTaxPaise / 2)),
            grandTotalPaise: toPaise(cartTotalPaise),
            paymentMethodLabel: paymentMethod.toUpperCase(),
        });

        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gst-invoice-${Date.now()}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function handleThermalPrint() {
        const rawBytes = buildEscPosReceiptBytes({
            restaurantName: tenantName,
            branchName,
            branchAddress,
            gstin,
            invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
            tableLabel:
                channel === 'pos_dine_in' && selectedTable
                    ? `Table ${selectedTable.tableNumber}`
                    : channel.toUpperCase(),
            cashierName: cashierEmail,
            issuedAtIso: new Date().toISOString(),
            items: cart.map((c) => ({
                name: c.dish.nameEn,
                quantity: c.quantity,
                lineTotalPaise: toPaise(c.dish.basePricePaise * c.quantity),
            })),
            subtotalPaise: toPaise(cartSubtotalPaise),
            discountPaise: toPaise(discountPaise),
            serviceChargePaise: toPaise(0),
            cgstPaise: toPaise(Math.floor(cartTaxPaise / 2)),
            sgstPaise: toPaise(cartTaxPaise - Math.floor(cartTaxPaise / 2)),
            grandTotalPaise: toPaise(cartTotalPaise),
            paymentMethodLabel: paymentMethod,
            openCashDrawer: paymentMethod === 'cash',
        });

        setFeedback(
            `ESC/POS thermal payload generated (${rawBytes.byteLength} bytes)${paymentMethod === 'cash' ? ' + RJ11 Cash Drawer Kick pulse' : ''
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
        <div className="flex min-h-screen flex-col bg-obsidian text-white lg:flex-row">
            {/* LEFT PANE: Floor Plan, Channel Switcher & Touchscreen Menu Grid */}
            <div className="flex flex-1 flex-col border-r border-obsidian-border">
                {/* Top POS Header Bar */}
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-obsidian-border bg-obsidian-elevated px-5 py-3.5">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold font-display font-bold text-obsidian">
                            R
                        </div>
                        <div>
                            <h1 className="font-display text-base font-bold tracking-tight">{tenantName}</h1>
                            <p className="text-[11px] text-stone-light">
                                {branchName} • {cashierEmail}
                            </p>
                        </div>
                    </div>

                    {/* Order Channel Tabs */}
                    <div className="flex rounded-xl border border-obsidian-border bg-obsidian p-1 text-xs font-semibold">
                        {(
                            [
                                { key: 'pos_dine_in', label: 'Dine-In (F2)' },
                                { key: 'pos_takeaway', label: 'Takeaway (F3)' },
                                { key: 'delivery', label: 'Delivery (F4)' },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setChannel(tab.key)}
                                className={`rounded-lg px-3.5 py-2 transition-colors ${channel === tab.key ? 'bg-gold text-obsidian' : 'text-stone-light hover:text-white'
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Network / IndexedDB Queue & Cash Drawer */}
                    <div className="flex items-center gap-2">
                        <StatusBadge tone={isOnline ? 'emerald' : 'amber'}>
                            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                            <span>{isOnline ? 'Online' : 'Offline Queue'}</span>
                            {queuedCount > 0 && <span>({queuedCount})</span>}
                        </StatusBadge>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowDrawerModal(true)}
                        >
                            <Vault className="h-3.5 w-3.5 text-gold" />
                            <span>Drawer</span>
                        </Button>
                    </div>
                </header>

                {/* Floor Plan Selector Strip (Dine-In) */}
                {channel === 'pos_dine_in' && (
                    <div className="border-b border-obsidian-border bg-obsidian px-5 py-3">
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-stone">
                                Floor Tables
                            </span>
                            {selectedTable?.activeSessionId && (
                                <button
                                    type="button"
                                    onClick={() => setShowMergeModal(true)}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline"
                                >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    <span>Transfer / Merge Table {selectedTable.tableNumber}</span>
                                </button>
                            )}
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                            {tables.map((t) => {
                                const isSelected = t.id === selectedTableId;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setSelectedTableId(t.id)}
                                        className={`flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2 text-left transition-colors ${isSelected
                                                ? 'border-gold bg-gold-muted text-white'
                                                : t.status !== 'available'
                                                    ? 'border-[#C9832B]/50 bg-obsidian-elevated text-white'
                                                    : 'border-obsidian-border bg-obsidian-elevated text-stone-light'
                                            }`}
                                    >
                                        <span className="font-display text-sm font-bold">{t.tableNumber}</span>
                                        <span className="text-[10px] uppercase tracking-wider text-gold">
                                            {t.runningTotalPaise > 0 ? formatINR(t.runningTotalPaise) : t.status}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Product Search & Category Bar */}
                <div className="space-y-3 border-b border-obsidian-border px-5 py-3.5">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone" />
                        <input
                            ref={searchInputRef}
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search dishes or press F1..."
                            className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian-elevated pl-10 pr-4 text-sm text-white focus:border-gold focus:outline-none"
                        />
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1">
                        <button
                            type="button"
                            onClick={() => setSelectedCategory('all')}
                            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${selectedCategory === 'all'
                                    ? 'bg-gold text-obsidian'
                                    : 'bg-obsidian-elevated text-stone-light'
                                }`}
                        >
                            All Items
                        </button>
                        {categories.map((c) => (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedCategory(c.id)}
                                className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${selectedCategory === c.id
                                        ? 'bg-gold text-obsidian'
                                        : 'bg-obsidian-elevated text-stone-light'
                                    }`}
                            >
                                {c.nameEn}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Touchscreen Product Grid */}
                <div className="grid flex-1 grid-cols-2 gap-3.5 overflow-y-auto p-5 sm:grid-cols-3 xl:grid-cols-4">
                    {filteredDishes.map((dish) => (
                        <button
                            key={dish.id}
                            type="button"
                            disabled={!dish.isAvailable}
                            onClick={() => addDish(dish)}
                            className="flex flex-col justify-between rounded-2xl border border-obsidian-border bg-obsidian-elevated p-4 text-left transition-colors hover:border-gold disabled:opacity-40"
                        >
                            <div>
                                <p className="text-[11px] text-stone">{dish.categoryName}</p>
                                <p className="mt-1 font-display text-sm font-bold leading-snug text-white">
                                    {dish.nameEn}
                                </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-obsidian-border pt-2.5">
                                <span className="font-display text-sm font-bold text-gold">
                                    {formatINR(dish.basePricePaise)}
                                </span>
                                <span className="rounded-lg bg-obsidian px-2 py-0.5 text-[11px] text-stone-light">
                                    {dish.isAvailable ? '+ Add' : '86'}
                                </span>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            {/* RIGHT PANE: Running Bill, Split Checkout & Thermal/PDF Actions */}
            <aside className="flex w-full shrink-0 flex-col justify-between bg-obsidian-elevated p-5 lg:w-[420px]">
                <div className="space-y-4 overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-obsidian-border pb-3">
                        <div>
                            <h2 className="font-display text-lg font-bold">
                                {channel === 'pos_dine_in' && selectedTable
                                    ? `Table ${selectedTable.tableNumber}`
                                    : channel === 'pos_takeaway'
                                        ? 'Takeaway Counter'
                                        : 'Delivery Dispatch'}
                            </h2>
                            {activeSessionRunningPaise > 0 && (
                                <p className="text-xs text-gold">
                                    Existing Running Tab: {formatINR(toPaise(activeSessionRunningPaise))}
                                </p>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsPriority((p) => !p)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${isPriority
                                    ? 'border-gold bg-gold text-obsidian'
                                    : 'border-obsidian-border bg-obsidian text-stone-light'
                                }`}
                        >
                            <Flame className="h-3.5 w-3.5" />
                            <span>RUSH</span>
                        </button>
                    </div>

                    {feedback && (
                        <div className="flex items-center gap-2 rounded-xl border border-[#2E7D5B]/40 bg-[#2E7D5B]/15 px-3.5 py-2.5 text-xs text-[#49B684]">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>{feedback}</span>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-3.5 py-2.5 text-xs text-[#FF8A8A]">
                            {errorMsg}
                        </div>
                    )}

                    {/* Current Cart Lines */}
                    <div className="space-y-2">
                        {cart.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-obsidian-border py-8 text-center text-xs text-stone">
                                Tap dishes on the left to add to ticket
                            </p>
                        ) : (
                            cart.map((line) => (
                                <div
                                    key={line.dish.id}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-obsidian-border bg-obsidian p-3 text-xs"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold text-white">{line.dish.nameEn}</p>
                                        <p className="text-gold">
                                            {formatINR(toPaise(line.dish.basePricePaise * line.quantity))}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => updateQty(line.dish.id, -1)}
                                            className="rounded-lg bg-obsidian-surface p-1.5"
                                        >
                                            <Minus className="h-3.5 w-3.5" />
                                        </button>
                                        <span className="w-6 text-center font-bold">{line.quantity}</span>
                                        <button
                                            type="button"
                                            onClick={() => updateQty(line.dish.id, 1)}
                                            className="rounded-lg bg-obsidian-surface p-1.5"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => updateQty(line.dish.id, -line.quantity)}
                                            className="ml-1 rounded-lg p-1.5 text-stone hover:text-[#E86B6B]"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Discount & Split Bill Controls */}
                    <div className="grid grid-cols-2 gap-3 border-t border-obsidian-border pt-3 text-xs">
                        <div>
                            <label className="mb-1 block text-stone-light">Discount (INR)</label>
                            <input
                                type="number"
                                min="0"
                                value={discountRupees}
                                onChange={(e) => setDiscountRupees(e.target.value)}
                                className="h-9 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white focus:border-gold focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="mb-1 flex items-center gap-1 text-stone-light">
                                <Split className="h-3.5 w-3.5 text-gold" />
                                <span>Split Ways</span>
                            </label>
                            <select
                                value={splitWays}
                                onChange={(e) => setSplitWays(Number(e.target.value))}
                                className="h-9 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white focus:border-gold focus:outline-none"
                            >
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                    <option key={n} value={n}>
                                        {n === 1 ? 'Full Bill (1x)' : `Split ${n} Ways`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Payment Tender Selector */}
                    <div className="space-y-2 border-t border-obsidian-border pt-3 text-xs">
                        <p className="font-semibold text-stone-light">Payment Tender</p>
                        <div className="grid grid-cols-4 gap-1.5">
                            {(
                                [
                                    { key: 'upi', label: 'UPI', icon: QrCode },
                                    { key: 'cash', label: 'Cash', icon: Banknote },
                                    { key: 'card', label: 'Card', icon: CreditCard },
                                    { key: 'razorpay_online', label: 'Online', icon: CreditCard },
                                ] as const
                            ).map((pm) => {
                                const Icon = pm.icon;
                                return (
                                    <button
                                        key={pm.key}
                                        type="button"
                                        onClick={() => setPaymentMethod(pm.key)}
                                        className={`flex flex-col items-center gap-1 rounded-xl border py-2 font-semibold ${paymentMethod === pm.key
                                                ? 'border-gold bg-gold text-obsidian'
                                                : 'border-obsidian-border bg-obsidian text-stone-light'
                                            }`}
                                    >
                                        <Icon className="h-3.5 w-3.5" />
                                        <span>{pm.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {paymentMethod === 'cash' && (
                            <input
                                type="number"
                                min="0"
                                value={tenderedRupees}
                                onChange={(e) => setTenderedRupees(e.target.value)}
                                placeholder="Cash Tendered (INR) for change calc..."
                                className="h-9 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white focus:border-gold focus:outline-none"
                            />
                        )}
                    </div>
                </div>

                {/* Totals & Checkout Action Buttons */}
                <div className="mt-4 space-y-3 border-t border-obsidian-border pt-4">
                    <div className="space-y-1 text-xs">
                        <div className="flex justify-between text-stone-light">
                            <span>New Items + GST</span>
                            <span>{formatINR(toPaise(cartTotalPaise))}</span>
                        </div>
                        <div className="flex justify-between font-display text-lg font-bold text-white">
                            <span>Total Payable</span>
                            <span className="text-gold">{formatINR(combinedBillPaise)}</span>
                        </div>
                        {splitWays > 1 && (
                            <p className="text-right text-[11px] text-gold">
                                Per Split ({splitWays}x): {formatINR(splitShares[0] ?? toPaise(0))}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleThermalPrint}
                        >
                            <Printer className="h-3.5 w-3.5" />
                            <span>ESC/POS Print</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleDownloadPdfInvoice}
                        >
                            <FileText className="h-3.5 w-3.5" />
                            <span>PDF Invoice</span>
                        </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                        <Button
                            type="button"
                            variant="obsidian"
                            size="touch"
                            disabled={cart.length === 0 || busy}
                            onClick={handleSendToKitchen}
                            className="border border-obsidian-border font-display text-sm font-bold"
                        >
                            Send KOT
                        </Button>
                        <Button
                            type="button"
                            variant="gold"
                            size="touch"
                            disabled={combinedBillPaise <= 0 || busy}
                            isLoading={busy}
                            onClick={handleSettleBill}
                            className="font-display text-sm font-bold"
                        >
                            Charge {formatINR(splitShares[0] ?? combinedBillPaise)}
                        </Button>
                    </div>
                </div>
            </aside>

            {/* Merge / Transfer Table Modal */}
            {showMergeModal && selectedTable && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-md space-y-4">
                        <h3 className="font-display text-lg font-bold">
                            Transfer or Merge Table {selectedTable.tableNumber}
                        </h3>
                        <form onSubmit={handleMergeOrTransfer} className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setMergeMode('transfer')}
                                    className={`rounded-xl border py-2.5 font-bold ${mergeMode === 'transfer'
                                            ? 'border-gold bg-gold text-obsidian'
                                            : 'border-obsidian-border bg-obsidian text-stone-light'
                                        }`}
                                >
                                    Transfer to Empty Table
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMergeMode('merge')}
                                    className={`rounded-xl border py-2.5 font-bold ${mergeMode === 'merge'
                                            ? 'border-gold bg-gold text-obsidian'
                                            : 'border-obsidian-border bg-obsidian text-stone-light'
                                        }`}
                                >
                                    Merge into Occupied Table
                                </button>
                            </div>

                            <select
                                required
                                value={mergeTargetTableId ?? ''}
                                onChange={(e) => setMergeTargetTableId(e.target.value as UUID)}
                                className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
                            >
                                <option value="" disabled>
                                    Select Destination Table
                                </option>
                                {tables
                                    .filter((t) => t.id !== selectedTable.id)
                                    .map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.tableNumber} ({t.status})
                                        </option>
                                    ))}
                            </select>

                            <div className="flex gap-2 pt-2">
                                <Button type="submit" variant="gold" className="flex-1">
                                    Confirm {mergeMode === 'transfer' ? 'Transfer' : 'Merge'}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="flex-1"
                                    onClick={() => setShowMergeModal(false)}
                                >
                                    Cancel
                                </Button>
                            </div>
                        </form>
                    </SurfaceCard>
                </div>
            )}

            {/* Cash Drawer & Shift Closing Modal */}
            {showDrawerModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-md space-y-4">
                        <h3 className="font-display text-lg font-bold">Cash Drawer & Shift Reconciliation</h3>
                        <form onSubmit={handleDrawerSubmit} className="space-y-3 text-xs">
                            <div>
                                <label className="mb-1 block text-stone-light">Opening Float (INR)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={floatRupees}
                                    onChange={(e) => setFloatRupees(e.target.value)}
                                    className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-stone-light">Counted Cash in Drawer (INR)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={countedRupees}
                                    onChange={(e) => setCountedRupees(e.target.value)}
                                    className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
                                />
                            </div>
                            <div className="flex gap-2 pt-2">
                                <Button type="submit" variant="gold" className="flex-1">
                                    Save / Close Shift
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="flex-1"
                                    onClick={() => setShowDrawerModal(false)}
                                >
                                    Close
                                </Button>
                            </div>
                        </form>
                    </SurfaceCard>
                </div>
            )}
        </div>
    );
}