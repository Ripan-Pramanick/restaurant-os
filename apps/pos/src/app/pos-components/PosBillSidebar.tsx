'use client';

import * as React from 'react';
import {
    Banknote,
    CheckCircle2,
    CreditCard,
    FileText,
    Flame,
    Minus,
    Plus,
    Printer,
    QrCode,
    Split,
    Trash2,
} from 'lucide-react';
import {
    formatINR,
    toPaise,
    type Paise,
    type PaymentMethod,
    type UUID,
} from '@restaurant-os/types';
import { Button } from '@restaurant-os/ui';
import type { PosChannel, PosMenuDish, PosTableNode, SessionOrderItem } from './types';

interface PosBillSidebarProps {
    channel: PosChannel;
    selectedTable: PosTableNode | undefined;
    activeSessionRunningPaise: number;
    sessionItems?: SessionOrderItem[];
    isPriority: boolean;
    onTogglePriority: () => void;
    feedback: string | null;
    errorMsg: string | null;
    cart: Array<{ dish: PosMenuDish; quantity: number; notes: string }>;
    onUpdateQty: (dishId: UUID, delta: number) => void;
    discountRupees: string;
    onDiscountChange: (val: string) => void;
    splitWays: number;
    onSplitWaysChange: (ways: number) => void;
    paymentMethod: Exclude<PaymentMethod, 'split'>;
    onPaymentMethodChange: (method: Exclude<PaymentMethod, 'split'>) => void;
    tenderedRupees: string;
    onTenderedChange: (val: string) => void;
    customerWhatsapp: string;
    onCustomerWhatsappChange: (val: string) => void;
    cartTotalPaise: number;
    combinedBillPaise: Paise;
    splitShares: Paise[];
    busy: boolean;
    onThermalPrint: () => void;
    onDownloadPdf: () => void;
    onSendToKitchen: () => void;
    onSettleBill: () => void;
}

export function PosBillSidebar({
    channel,
    selectedTable,
    activeSessionRunningPaise,
    sessionItems = [],
    isPriority,
    onTogglePriority,
    feedback,
    errorMsg,
    cart,
    onUpdateQty,
    discountRupees,
    onDiscountChange,
    splitWays,
    onSplitWaysChange,
    paymentMethod,
    onPaymentMethodChange,
    tenderedRupees,
    onTenderedChange,
    customerWhatsapp,
    onCustomerWhatsappChange,
    cartTotalPaise,
    combinedBillPaise,
    splitShares,
    busy,
    onThermalPrint,
    onDownloadPdf,
    onSendToKitchen,
    onSettleBill,
}: PosBillSidebarProps) {
    return (
        <aside className="flex w-full shrink-0 flex-col justify-between bg-obsidian-elevated p-5 lg:h-screen lg:w-[420px] lg:overflow-hidden">
            {/* Top Scrollable Area (Cart + Controls) */}
            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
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
                            <div className="mt-1 space-y-1">
                                <p className="text-xs text-gold">
                                    Existing Running Tab: {formatINR(toPaise(activeSessionRunningPaise))}
                                </p>
                                {sessionItems.length > 0 && (
                                    <div className="space-y-0.5 rounded-lg border border-obsidian-border/80 bg-obsidian/70 px-2.5 py-1.5 text-[11px] text-stone-light">
                                        {sessionItems.map((si) => (
                                            <div key={si.menuItemId} className="flex justify-between gap-2">
                                                <span className="truncate">
                                                    {si.quantity}x {si.name}
                                                </span>
                                                <span className="shrink-0 text-white">
                                                    {formatINR(si.lineTotalPaise)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={onTogglePriority}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                            isPriority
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
                                        onClick={() => onUpdateQty(line.dish.id, -1)}
                                        className="rounded-lg bg-obsidian-surface p-1.5"
                                    >
                                        <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="w-6 text-center font-bold">{line.quantity}</span>
                                    <button
                                        type="button"
                                        onClick={() => onUpdateQty(line.dish.id, 1)}
                                        className="rounded-lg bg-obsidian-surface p-1.5"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onUpdateQty(line.dish.id, -line.quantity)}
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
                            onChange={(e) => onDiscountChange(e.target.value)}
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
                            onChange={(e) => onSplitWaysChange(Number(e.target.value))}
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
                                    onClick={() => onPaymentMethodChange(pm.key)}
                                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 font-semibold ${
                                        paymentMethod === pm.key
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
                            onChange={(e) => onTenderedChange(e.target.value)}
                            placeholder="Cash Tendered (INR) for change calc..."
                            className="h-9 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white focus:border-gold focus:outline-none"
                        />
                    )}
                </div>

                {/* Customer WhatsApp Number */}
                <div className="space-y-1 border-t border-obsidian-border pt-3 text-xs">
                    <label className="block font-semibold text-stone-light">
                        Customer WhatsApp (Optional — blank rakhle QR E-Bill asbe)
                    </label>
                    <input
                        type="tel"
                        value={customerWhatsapp}
                        onChange={(e) => onCustomerWhatsappChange(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="h-9 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white focus:border-gold focus:outline-none"
                    />
                </div>
            </div>

            {/* Bottom Fixed Totals & Action Footer */}
            <div className="mt-4 shrink-0 space-y-3 border-t border-obsidian-border pt-4">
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
                    <Button type="button" variant="outline" size="sm" onClick={onThermalPrint}>
                        <Printer className="h-3.5 w-3.5" />
                        <span>ESC/POS Print</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={onDownloadPdf}>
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
                        onClick={onSendToKitchen}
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
                        onClick={onSettleBill}
                        className="font-display text-sm font-bold"
                    >
                        Charge {formatINR(splitShares[0] ?? combinedBillPaise)}
                    </Button>
                </div>
            </div>
        </aside>
    );
}
