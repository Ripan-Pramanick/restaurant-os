'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, Receipt } from 'lucide-react';
import { decodeBillFromZeroDbParam } from '@/lib/ebill-qr';

function EbillReceiptContent() {
    const searchParams = useSearchParams();
    const rawData = searchParams.get('d') ?? '';
    const bill = React.useMemo(() => decodeBillFromZeroDbParam(rawData), [rawData]);

    if (!bill) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-center text-white">
                <div className="max-w-sm space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
                    <p className="text-sm font-bold text-amber-400">Invalid or Empty E-Bill QR</p>
                    <p className="text-xs text-neutral-400">
                        POS counter থেকে জেনারেট করা বৈধ QR কোড স্ক্যান করুন।
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-neutral-950 px-4 py-8 text-neutral-900">
            <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-2xl print:shadow-none">
                <div className="border-b border-dashed border-neutral-300 pb-4 text-center">
                    <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                        <Receipt className="h-5 w-5" />
                    </div>
                    <h1 className="text-lg font-extrabold tracking-tight">{bill.r}</h1>
                    <p className="text-xs text-neutral-500">{bill.b}</p>
                    {bill.g && (
                        <p className="mt-0.5 font-mono text-[11px] text-neutral-600">
                            GSTIN: {bill.g}
                        </p>
                    )}
                </div>

                <div className="mt-4 flex justify-between text-xs text-neutral-600">
                    <div>
                        <p className="font-bold text-neutral-900">{bill.i}</p>
                        <p>{bill.t}</p>
                    </div>
                    <div className="text-right">
                        <p>{new Date(bill.dt).toLocaleDateString('en-IN')}</p>
                        <p className="font-semibold uppercase text-emerald-700">PAID ({bill.pm})</p>
                    </div>
                </div>

                <div className="mt-4 border-y border-dashed border-neutral-300 py-3">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="border-b border-neutral-200 text-left text-neutral-500">
                                <th className="pb-1.5">Item</th>
                                <th className="pb-1.5 text-center">Qty</th>
                                <th className="pb-1.5 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                            {bill.it.map(([name, qty, paise], idx) => (
                                <tr key={idx}>
                                    <td className="py-2 font-medium">{name}</td>
                                    <td className="py-2 text-center">{qty}</td>
                                    <td className="py-2 text-right font-semibold">
                                        ₹{(paise / 100).toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="mt-3 space-y-1 text-xs">
                    <div className="flex justify-between text-neutral-600">
                        <span>Subtotal</span>
                        <span>₹{(bill.sub / 100).toFixed(2)}</span>
                    </div>
                    {bill.dis > 0 && (
                        <div className="flex justify-between text-emerald-700">
                            <span>Discount</span>
                            <span>-₹{(bill.dis / 100).toFixed(2)}</span>
                        </div>
                    )}
                    <div className="flex justify-between text-neutral-600">
                        <span>GST (CGST + SGST)</span>
                        <span>₹{(bill.tax / 100).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-t border-neutral-300 pt-2 text-base font-extrabold">
                        <span>Grand Total</span>
                        <span>₹{(bill.tot / 100).toFixed(2)}</span>
                    </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-dashed border-neutral-300 pt-4 print:hidden">
                    <span className="text-[11px] text-neutral-400">Zero-DB Digital E-Bill</span>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Save / Print PDF</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function ZeroDbEbillPage() {
    return (
        <React.Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-neutral-950 text-xs text-neutral-400">
                    Loading E-Bill...
                </div>
            }
        >
            <EbillReceiptContent />
        </React.Suspense>
    );
}
