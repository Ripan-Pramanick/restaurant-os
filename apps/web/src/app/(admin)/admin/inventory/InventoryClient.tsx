'use client';

import * as React from 'react';
import { AlertTriangle, Boxes, History, Plus, Scale } from 'lucide-react';
import type { InventoryBalanceView, StockMovementView } from '@restaurant-os/inventory-engine';
import { formatINR, toPaise, type UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { createInventoryItemAction, recordStockAdjustmentAction } from './actions';

export function InventoryClient({
  balances,
  movements,
}: {
  balances: InventoryBalanceView[];
  movements: StockMovementView[];
}) {
  const [sku, setSku] = React.useState('');
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState('Proteins & Dairy');
  const [baseUnit, setBaseUnit] = React.useState<'g' | 'ml' | 'pcs'>('g');
  const [purchaseUnit, setPurchaseUnit] = React.useState('kg');
  const [conversion, setConversion] = React.useState('1000');
  const [reorderLevel, setReorderLevel] = React.useState('2000');
  const [costPerUnit, setCostPerUnit] = React.useState('420');
  const [isPerishable, setIsPerishable] = React.useState(true);

  const [adjItemId, setAdjItemId] = React.useState<UUID>(balances[0]?.id ?? '');
  const [adjType, setAdjType] = React.useState<'wastage' | 'manual_adjustment'>('wastage');
  const [adjQty, setAdjQty] = React.useState('');
  const [adjNotes, setAdjNotes] = React.useState('');

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const totalValuationPaise = balances.reduce((acc, b) => acc + b.valuationPaise, 0);
  const lowStockCount = balances.filter((b) => b.isLowStock).length;

  async function handleAddIngredient(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);

    const res = await createInventoryItemAction({
      sku: sku.trim(),
      name: name.trim(),
      category: category.trim(),
      baseUnit,
      purchaseUnit: purchaseUnit.trim(),
      unitConversionFactor: Number(conversion),
      reorderLevelBaseQty: Number(reorderLevel),
      costPerPurchaseUnitRupees: Number(costPerUnit),
      isPerishable,
    });

    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to add ingredient');
      return;
    }

    setSku('');
    setName('');
  }

  async function handleRecordAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjItemId) return;
    setErrorMsg(null);
    setBusy(true);

    const numericQty = Number(adjQty);
    const signedDelta = adjType === 'wastage' ? -Math.abs(numericQty) : numericQty;

    const res = await recordStockAdjustmentAction({
      inventoryItemId: adjItemId,
      movementType: adjType,
      quantityDeltaBase: signedDelta,
      notes: adjNotes.trim(),
    });

    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to record movement');
      return;
    }

    setAdjQty('');
    setAdjNotes('');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Immutable Append-Only Stock Ledger</StatusBadge>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            Inventory Valuation, Wastage & Batch Ledger
          </h2>
        </div>

        <div className="flex gap-4">
          <SurfaceCard surface="obsidian" className="px-5 py-3">
            <p className="text-[11px] uppercase tracking-wider text-stone">Stock Valuation</p>
            <p className="font-display text-xl font-bold text-gold">
              {formatINR(toPaise(totalValuationPaise))}
            </p>
          </SurfaceCard>
          <SurfaceCard surface="obsidian" className="px-5 py-3">
            <p className="text-[11px] uppercase tracking-wider text-stone">Low Stock Alerts</p>
            <p className="font-display text-xl font-bold text-[#E86B6B]">{lowStockCount}</p>
          </SurfaceCard>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Add Ingredient Form */}
        <SurfaceCard surface="obsidian" className="space-y-4 lg:col-span-2">
          <h3 className="font-display text-base font-semibold text-gold">
            Register Raw Ingredient & Unit Conversion
          </h3>
          <form onSubmit={handleAddIngredient} className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="SKU (e.g. ING-PAN-01)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ingredient Name (e.g. Malai Paneer)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <select
              value={baseUnit}
              onChange={(e) => setBaseUnit(e.target.value as 'g' | 'ml' | 'pcs')}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            >
              <option value="g">Recipe Base Unit: Grams (g)</option>
              <option value="ml">Recipe Base Unit: Milliliters (ml)</option>
              <option value="pcs">Recipe Base Unit: Pieces (pcs)</option>
            </select>

            <input
              type="text"
              required
              value={purchaseUnit}
              onChange={(e) => setPurchaseUnit(e.target.value)}
              placeholder="Purchase Unit (e.g. kg, L, box)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={conversion}
              onChange={(e) => setConversion(e.target.value)}
              placeholder="Base units per purchase unit (1000)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <input
              type="number"
              min="0"
              required
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
              placeholder="Reorder Alert Level (Base Units)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={costPerUnit}
              onChange={(e) => setCostPerUnit(e.target.value)}
              placeholder="Cost per Purchase Unit (INR)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <label className="flex items-center gap-2 rounded-xl border border-obsidian-border bg-obsidian px-3 text-xs text-stone-light">
              <input
                type="checkbox"
                checked={isPerishable}
                onChange={(e) => setIsPerishable(e.target.checked)}
              />
              <span>Track Expiry / Batch</span>
            </label>

            <div className="sm:col-span-3">
              <Button type="submit" variant="gold" isLoading={busy}>
                <Plus className="h-4 w-4" />
                <span>Create Ingredient SKU</span>
              </Button>
            </div>
          </form>
        </SurfaceCard>

        {/* Wastage & Stock Adjustment Form */}
        <SurfaceCard surface="obsidian" className="space-y-4">
          <h3 className="font-display text-base font-semibold text-gold">
            Wastage & Stock Adjustment
          </h3>
          <form onSubmit={handleRecordAdjustment} className="space-y-3">
            <select
              value={adjItemId}
              onChange={(e) => setAdjItemId(e.target.value as UUID)}
              required
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            >
              <option value="" disabled>
                Select Ingredient
              </option>
              {balances.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currentBaseQty} {b.baseUnit})
                </option>
              ))}
            </select>

            <select
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as 'wastage' | 'manual_adjustment')}
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            >
              <option value="wastage">Record Kitchen Wastage / Spoilage</option>
              <option value="manual_adjustment">Physical Audit Adjustment (+/-)</option>
            </select>

            <input
              type="number"
              step="0.01"
              required
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
              placeholder="Quantity in Base Units (g / ml / pcs)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <input
              type="text"
              required
              value={adjNotes}
              onChange={(e) => setAdjNotes(e.target.value)}
              placeholder="Reason (e.g. Expired batch, trim loss)"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-sm text-white"
            />

            <Button type="submit" variant="outline" size="sm" isLoading={busy} className="w-full">
              <Scale className="h-4 w-4 text-gold" />
              <span>Append Ledger Entry</span>
            </Button>
          </form>
        </SurfaceCard>
      </div>

      {/* Live Stock Balances Table */}
      <SurfaceCard surface="obsidian" className="overflow-x-auto">
        <div className="mb-4 flex items-center gap-2">
          <Boxes className="h-4 w-4 text-gold" />
          <h3 className="font-display text-base font-semibold">Live Stock Balances & Valuation</h3>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="border-b border-obsidian-border text-stone">
            <tr>
              <th className="py-2.5">SKU</th>
              <th className="py-2.5">Ingredient</th>
              <th className="py-2.5">On Hand</th>
              <th className="py-2.5">Reorder Level</th>
              <th className="py-2.5">Valuation</th>
              <th className="py-2.5">Expiry</th>
              <th className="py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-obsidian-border">
            {balances.map((item) => (
              <tr key={item.id}>
                <td className="py-3 font-mono text-stone-light">{item.sku}</td>
                <td className="py-3 font-semibold text-white">{item.name}</td>
                <td className="py-3 font-mono text-white">
                  {item.currentBaseQty} {item.baseUnit}
                </td>
                <td className="py-3 font-mono text-stone-light">
                  {item.reorderLevelBaseQty} {item.baseUnit}
                </td>
                <td className="py-3 font-semibold text-gold">{formatINR(item.valuationPaise)}</td>
                <td className="py-3 text-stone-light">{item.nearestExpiryDate ?? '—'}</td>
                <td className="py-3">
                  {item.isLowStock ? (
                    <StatusBadge tone="crimson">
                      <AlertTriangle className="h-3 w-3" /> Low Stock
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="emerald">Healthy</StatusBadge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SurfaceCard>

      {/* Immutable Stock Movement Ledger */}
      <SurfaceCard surface="obsidian" className="overflow-x-auto">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-4 w-4 text-gold" />
          <h3 className="font-display text-base font-semibold">Recent Stock Ledger Movements</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-obsidian-border text-stone">
            <tr>
              <th className="py-2.5">Timestamp</th>
              <th className="py-2.5">Ingredient</th>
              <th className="py-2.5">Type</th>
              <th className="py-2.5">Delta</th>
              <th className="py-2.5">Batch</th>
              <th className="py-2.5">Reference / Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-obsidian-border">
            {movements.map((m) => (
              <tr key={m.id}>
                <td className="py-2.5 font-mono text-stone-light">
                  {m.createdAt.slice(0, 16).replace('T', ' ')}
                </td>
                <td className="py-2.5 font-semibold text-white">{m.itemName}</td>
                <td className="py-2.5">
                  <StatusBadge tone={m.quantityDeltaBase >= 0 ? 'emerald' : 'amber'}>
                    {m.movementType}
                  </StatusBadge>
                </td>
                <td className="py-2.5 font-mono font-bold">
                  {m.quantityDeltaBase > 0 ? `+${m.quantityDeltaBase}` : m.quantityDeltaBase}{' '}
                  {m.baseUnit}
                </td>
                <td className="py-2.5 font-mono text-stone-light">{m.batchCode ?? '—'}</td>
                <td className="py-2.5 text-stone-light">{m.notes ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SurfaceCard>
    </div>
  );
}