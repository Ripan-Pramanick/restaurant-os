'use client';

import * as React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { UUID } from '@restaurant-os/types';
import { Button, SurfaceCard } from '@restaurant-os/ui';
import type {
    CustomerEbillQrState,
    PosTableNode,
    UpiQrModalState,
} from './types';

interface PosModalsProps {
    tenantName: string;
    busy: boolean;
    tables: PosTableNode[];
    selectedTable: PosTableNode | undefined;

    showMergeModal: boolean;
    mergeMode: 'transfer' | 'merge';
    mergeTargetTableId: UUID | undefined;
    onMergeModeChange: (mode: 'transfer' | 'merge') => void;
    onMergeTargetChange: (id: UUID) => void;
    onMergeSubmit: (e: React.FormEvent) => void;
    onCloseMergeModal: () => void;

    showDrawerModal: boolean;
    floatRupees: string;
    countedRupees: string;
    onFloatChange: (val: string) => void;
    onCountedChange: (val: string) => void;
    onDrawerSubmit: (e: React.FormEvent) => void;
    onCloseDrawerModal: () => void;

    upiQrModal: UpiQrModalState | null;
    onConfirmManualUpi: (modalData: UpiQrModalState) => Promise<void>;
    onCloseUpiQrModal: () => void;

    customerEbillQrModal: CustomerEbillQrState | null;
    onDownloadPdf: () => void;
    onCloseCustomerEbillModal: () => void;

    showWaLinkModal: boolean;
    waConnected: boolean;
    waStatusText: string;
    waLinkQrDataUrl: string | null;
    onCloseWaLinkModal: () => void;
}

export function PosModals({
    tenantName,
    busy,
    tables,
    selectedTable,
    showMergeModal,
    mergeMode,
    mergeTargetTableId,
    onMergeModeChange,
    onMergeTargetChange,
    onMergeSubmit,
    onCloseMergeModal,
    showDrawerModal,
    floatRupees,
    countedRupees,
    onFloatChange,
    onCountedChange,
    onDrawerSubmit,
    onCloseDrawerModal,
    upiQrModal,
    onConfirmManualUpi,
    onCloseUpiQrModal,
    customerEbillQrModal,
    onDownloadPdf,
    onCloseCustomerEbillModal,
    showWaLinkModal,
    waConnected,
    waStatusText,
    waLinkQrDataUrl,
    onCloseWaLinkModal,
}: PosModalsProps) {
    return (
        <>
            {/* 1. Merge / Transfer Table Modal */}
            {showMergeModal && selectedTable && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-md space-y-4">
                        <h3 className="font-display text-lg font-bold">
                            Transfer or Merge Table {selectedTable.tableNumber}
                        </h3>
                        <form onSubmit={onMergeSubmit} className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => onMergeModeChange('transfer')}
                                    className={`rounded-xl border py-2.5 font-bold ${
                                        mergeMode === 'transfer'
                                            ? 'border-gold bg-gold text-obsidian'
                                            : 'border-obsidian-border bg-obsidian text-stone-light'
                                    }`}
                                >
                                    Transfer to Empty Table
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onMergeModeChange('merge')}
                                    className={`rounded-xl border py-2.5 font-bold ${
                                        mergeMode === 'merge'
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
                                onChange={(e) => onMergeTargetChange(e.target.value as UUID)}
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
                                    onClick={onCloseMergeModal}
                                >
                                    Cancel
                                </Button>
                            </div>
                        </form>
                    </SurfaceCard>
                </div>
            )}

            {/* 2. Cash Drawer & Shift Closing Modal */}
            {showDrawerModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-md space-y-4">
                        <h3 className="font-display text-lg font-bold">Cash Drawer &amp; Shift Reconciliation</h3>
                        <form onSubmit={onDrawerSubmit} className="space-y-3 text-xs">
                            <div>
                                <label className="mb-1 block text-stone-light">Opening Float (INR)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={floatRupees}
                                    onChange={(e) => onFloatChange(e.target.value)}
                                    className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-stone-light">Counted Cash in Drawer (INR)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={countedRupees}
                                    onChange={(e) => onCountedChange(e.target.value)}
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
                                    onClick={onCloseDrawerModal}
                                >
                                    Close
                                </Button>
                            </div>
                        </form>
                    </SurfaceCard>
                </div>
            )}

            {/* 3. Dynamic UPI QR Code Payment Modal (Auto-Closes on Payment) */}
            {upiQrModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-sm space-y-4 text-center">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                                Scan &amp; Pay via UPI
                            </p>
                            <h3 className="mt-1 font-display text-2xl font-bold text-white">
                                ₹{upiQrModal.amountRupees}
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-light">
                                {tenantName} • {upiQrModal.tableLabel}
                            </p>
                        </div>

                        <div className="mx-auto inline-flex rounded-2xl bg-white p-4 shadow-lg">
                            {upiQrModal.qrImageUrl ? (
                                <img
                                    src={upiQrModal.qrImageUrl}
                                    alt="UPI Payment QR"
                                    className="h-[220px] w-[220px] object-contain"
                                />
                            ) : (
                                <QRCodeSVG value={upiQrModal.upiUri} size={200} />
                            )}
                        </div>

                        <div className="space-y-1">
                            <p className="font-mono text-xs text-gold">{upiQrModal.upiId}</p>
                            {upiQrModal.qrId ? (
                                <p className="animate-pulse text-[11px] font-medium text-[#49B684]">
                                    Waiting for payment... Payment complete hole auto-close hobe
                                </p>
                            ) : (
                                <p className="text-[11px] text-stone-light">
                                    GPay, PhonePe, Paytm diye scan korlei ₹{upiQrModal.amountRupees} auto-fill hobe
                                </p>
                            )}
                        </div>

                        <div className="flex gap-2 pt-2">
                            <Button
                                type="button"
                                variant="gold"
                                className="flex-1 font-bold"
                                isLoading={busy}
                                onClick={() => void onConfirmManualUpi(upiQrModal)}
                            >
                                Payment Received
                            </Button>
                            <Button type="button" variant="outline" onClick={onCloseUpiQrModal}>
                                Cancel
                            </Button>
                        </div>
                    </SurfaceCard>
                </div>
            )}

            {/* 4. Zero-Database Customer E-Bill QR Modal */}
            {customerEbillQrModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-sm space-y-4 text-center">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#49B684]">
                                Payment Complete • Scan for E-Bill
                            </p>
                            <h3 className="mt-1 font-display text-xl font-bold text-white">
                                {customerEbillQrModal.invoiceNumber} (₹{customerEbillQrModal.amountRupees})
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-light">
                                {customerEbillQrModal.note ??
                                    'Ei QR scan korlei customer-er phone-e digital bill khulbe (No Database)'}
                            </p>
                        </div>

                        <div className="mx-auto inline-flex rounded-2xl bg-white p-4 shadow-lg">
                            <QRCodeSVG value={customerEbillQrModal.ebillUrl} size={210} />
                        </div>

                        <div className="flex gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                className="flex-1"
                                onClick={onDownloadPdf}
                            >
                                Download PDF
                            </Button>
                            <Button
                                type="button"
                                variant="gold"
                                className="flex-1 font-bold"
                                onClick={onCloseCustomerEbillModal}
                            >
                                Done
                            </Button>
                        </div>
                    </SurfaceCard>
                </div>
            )}

            {/* 5. Link Restaurant WhatsApp Modal */}
            {showWaLinkModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <SurfaceCard surface="obsidian" className="w-full max-w-sm space-y-4 text-center">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                                Restaurant WhatsApp Setup
                            </p>
                            <h3 className="mt-1 font-display text-lg font-bold text-white">
                                {waConnected ? 'WhatsApp Connected' : 'Link WhatsApp Account'}
                            </h3>
                            <p className="mt-1 text-xs text-stone-light">{waStatusText}</p>
                        </div>

                        {waLinkQrDataUrl && !waConnected && (
                            <div className="mx-auto inline-flex rounded-2xl bg-white p-4 shadow-lg">
                                <img
                                    src={waLinkQrDataUrl}
                                    alt="Link WhatsApp QR"
                                    className="h-[220px] w-[220px] object-contain"
                                />
                            </div>
                        )}

                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={onCloseWaLinkModal}
                        >
                            Close
                        </Button>
                    </SurfaceCard>
                </div>
            )}
        </>
    );
}
