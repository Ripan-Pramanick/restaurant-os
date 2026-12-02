'use client';

import * as React from 'react';
import {
    ArrowRightLeft,
    CloudOff,
    MessageCircle,
    Search,
    Vault,
    Wifi,
} from 'lucide-react';
import { formatINR, type UUID } from '@restaurant-os/types';
import { Button, StatusBadge } from '@restaurant-os/ui';
import type { PosChannel, PosMenuDish, PosTableNode } from './types';

interface PosMenuPaneProps {
    tenantName: string;
    branchName: string;
    cashierEmail: string;
    channel: PosChannel;
    onChannelChange: (channel: PosChannel) => void;
    isOnline: boolean;
    queuedCount: number;
    waConnected: boolean;
    onOpenWaLink: () => void;
    onOpenDrawer: () => void;
    tables: PosTableNode[];
    selectedTableId: UUID | undefined;
    selectedTable: PosTableNode | undefined;
    onSelectTable: (tableId: UUID) => void;
    onOpenMergeModal: () => void;
    searchInputRef: React.RefObject<HTMLInputElement>;
    searchQuery: string;
    onSearchChange: (q: string) => void;
    categories: Array<{ id: UUID; nameEn: string }>;
    selectedCategory: UUID | 'all';
    onSelectCategory: (cat: UUID | 'all') => void;
    filteredDishes: PosMenuDish[];
    onAddDish: (dish: PosMenuDish) => void;
}

export function PosMenuPane({
    tenantName,
    branchName,
    cashierEmail,
    channel,
    onChannelChange,
    isOnline,
    queuedCount,
    waConnected,
    onOpenWaLink,
    onOpenDrawer,
    tables,
    selectedTableId,
    selectedTable,
    onSelectTable,
    onOpenMergeModal,
    searchInputRef,
    searchQuery,
    onSearchChange,
    categories,
    selectedCategory,
    onSelectCategory,
    filteredDishes,
    onAddDish,
}: PosMenuPaneProps) {
    return (
        <div className="flex min-w-0 flex-1 flex-col border-r border-obsidian-border lg:h-screen lg:min-h-0 lg:overflow-hidden">
            {/* Top POS Header Bar */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-obsidian-border bg-obsidian-elevated px-5 py-2.5">
                <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center overflow-hidden font-display font-bold text-obsidian h-14 w-14 shrink-0"><img src="/logo.webp" alt="Logo" className="h-full w-full object-contain" /></div>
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
                            onClick={() => onChannelChange(tab.key)}
                            className={`rounded-lg px-3.5 py-2 transition-colors ${
                                channel === tab.key
                                    ? 'bg-gold text-obsidian'
                                    : 'text-stone-light hover:text-white'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Network, WhatsApp Link & Cash Drawer */}
                <div className="flex items-center gap-2">
                    <StatusBadge tone={isOnline ? 'emerald' : 'amber'}>
                        {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                        <span>{isOnline ? 'Online' : 'Offline Queue'}</span>
                        {queuedCount > 0 && <span>({queuedCount})</span>}
                    </StatusBadge>

                    <Button type="button" variant="outline" size="sm" onClick={onOpenWaLink}>
                        <MessageCircle
                            className={`h-3.5 w-3.5 ${
                                waConnected ? 'text-[#49B684]' : 'text-amber-400'
                            }`}
                        />
                        <span>{waConnected ? 'WA Linked' : 'Link WhatsApp'}</span>
                    </Button>

                    <Button type="button" variant="outline" size="sm" onClick={onOpenDrawer}>
                        <Vault className="h-3.5 w-3.5 text-gold" />
                        <span>Drawer</span>
                    </Button>
                </div>
            </header>

            {/* Floor Plan Selector Strip (Dine-In) */}
            {channel === 'pos_dine_in' && (
                <div className="shrink-0 border-b border-obsidian-border bg-obsidian px-5 py-3">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-stone">
                            Floor Tables
                        </span>
                        {selectedTable?.activeSessionId && (
                            <button
                                type="button"
                                onClick={onOpenMergeModal}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline"
                            >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                                <span>Transfer / Merge Table {selectedTable.tableNumber}</span>
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {tables.map((t) => {
                            const isSelected = t.id === selectedTableId;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => onSelectTable(t.id)}
                                    className={`flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2 text-left transition-colors ${
                                        isSelected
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
            <div className="shrink-0 space-y-3 border-b border-obsidian-border px-5 py-3.5">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone" />
                    <input
                        ref={searchInputRef}
                        type="search"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Search dishes or press F1..."
                        className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian-elevated pl-10 pr-4 text-sm text-white focus:border-gold focus:outline-none"
                    />
                </div>

                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => onSelectCategory('all')}
                        className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                            selectedCategory === 'all'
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
                            onClick={() => onSelectCategory(c.id)}
                            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                                selectedCategory === c.id
                                    ? 'bg-gold text-obsidian'
                                    : 'bg-obsidian-elevated text-stone-light'
                            }`}
                        >
                            {c.nameEn}
                        </button>
                    ))}
                </div>
            </div>

            {/* Independently Scrollable Touchscreen Product Grid */}
            <div className="grid flex-1 auto-rows-max grid-cols-2 gap-3.5 overflow-y-auto p-5 sm:grid-cols-3 xl:grid-cols-4">
                {filteredDishes.map((dish) => (
                    <button
                        key={dish.id}
                        type="button"
                        disabled={!dish.isAvailable}
                        onClick={() => onAddDish(dish)}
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
    );
}
