'use client';

import * as React from 'react';
import { ChefHat, PackageCheck, Plus, Truck } from 'lucide-react';
import type { InventoryBalanceView } from '@restaurant-os/inventory-engine';
import { formatINR, toPaise, type UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import {
  createAndReceivePurchaseOrderAction,
  createSupplierAction,
  saveRecipeAction,
} from '../inventory/actions';

export function ProcurementClient({
  ingredients,
  menuItems,
  suppliers,
  purchaseOrders,
}: {
  ingredients: InventoryBalanceView[];
  menuItems: Array<{ id: UUID; nameEn: string }>;
  suppliers: Array<{ id: UUID; name: string; contactPerson: string | null; phone: string | null }>;
  purchaseOrders: Array<{
    id: UUID;
    poNumber: string;
    status: string;
    totalPaise: number;
    supplierName: string;
  }>;
}) {
  // Recipe Builder State
  const [menuItemId, setMenuItemId] = React.useState<UUID>(menuItems[0]?.id ?? '');
  const [recipeIngId, setRecipeIngId] = React.useState<UUID>(ingredients[0]?.id ?? '');
  const [qtyBase, setQtyBase] = React.useState('180');
  const [wastageBps, setWastageBps] = React.useState('500');

  // Supplier State
  const [supName, setSupName] = React.useState('');
  const [supPhone, setSupPhone] = React.useState('');

  // PO & GRN State
  const [poSupplierId, setPoSupplierId] = React.useState<UUID>(suppliers[0]?.id ?? '');
  const [poItemId, setPoItemId] = React.useState<UUID>(ingredients[0]?.id ?? '');
  const [poQty, setPoQty] = React.useState('10');
  const [poPriceRupees, setPoPriceRupees] = React.useState('420');
  const [batchCode, setBatchCode] = React.useState('BATCH-01');
  const [expiresAt, setExpiresAt] = React.useState('');

  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleSaveRecipe(e: React.FormEvent) {
    e.preventDefault();
    if (!menuItemId || !recipeIngId) return;
    setBusy(true);
    setErrorMsg(null);
    setMessage(null);

    const res = await saveRecipeAction({
      menuItemId,
      yieldPortions: 1,
      ingredients: [
        {
          inventoryItemId: recipeIngId,
          quantityBaseRequired: Number(qtyBase),
          wastageFactorBps: Number(wastageBps),
        },
      ],
    });

    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to save recipe');
      return;
    }
    setMessage('Dish recipe saved. Future sales will automatically deduct ingredient stock.');
  }

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const phone = supPhone.trim();
    const res = await createSupplierAction({
      name: supName.trim(),
      ...(phone ? { phone } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to create supplier');
      return;
    }
    setSupName('');
    setSupPhone('');
    setMessage('Supplier added to vendor directory.');
  }

  async function handleCreateAndReceivePo(e: React.FormEvent) {
    e.preventDefault();
    if (!poSupplierId || !poItemId) return;
    setBusy(true);
    setErrorMsg(null);

    const batch = batchCode.trim();
    const exp = expiresAt.trim();

    const res = await createAndReceivePurchaseOrderAction({
      supplierId: poSupplierId,
      inventoryItemId: poItemId,
      orderedPurchaseQty: Number(poQty),
      unitPriceRupees: Number(poPriceRupees),
      ...(batch ? { batchCode: batch } : {}),
      ...(exp ? { expiresAt: exp } : {}),
      receiveImmediately: true,
    });

    setBusy(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'PO / GRN failed');
      return;
    }
    setMessage(
      `Purchase Order ${res.data.poNumber} received into stock ledger & weighted average cost updated.`
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <StatusBadge tone="gold">Automated COGS & Vendor Supply Chain</StatusBadge>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
          Recipe Builder, Suppliers & Purchase Orders (GRN)
        </h2>
      </div>

      {message && (
        <div className="rounded-xl border border-[#2E7D5B]/40 bg-[#2E7D5B]/15 px-4 py-3 text-xs text-[#49B684]">
          {message}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recipe Builder */}
        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">
              Recipe Builder (Auto-Consumption Link)
            </h3>
          </div>
          <form onSubmit={handleSaveRecipe} className="space-y-3 text-xs">
            <select
              value={menuItemId}
              onChange={(e) => setMenuItemId(e.target.value as UUID)}
              required
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            >
              <option value="" disabled>
                Select Menu Dish
              </option>
              {menuItems.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nameEn}
                </option>
              ))}
            </select>

            <select
              value={recipeIngId}
              onChange={(e) => setRecipeIngId(e.target.value as UUID)}
              required
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            >
              <option value="" disabled>
                Select Raw Ingredient
              </option>
              {ingredients.map((ing) => (
                <option key={ing.id} value={ing.id}>
                  {ing.name} ({ing.baseUnit})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={qtyBase}
                onChange={(e) => setQtyBase(e.target.value)}
                placeholder="Qty per portion (g / ml / pcs)"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
              <input
                type="number"
                min="0"
                max="5000"
                value={wastageBps}
                onChange={(e) => setWastageBps(e.target.value)}
                placeholder="Prep Wastage BPS (500 = 5%)"
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
            </div>

            <Button type="submit" variant="gold" isLoading={busy} className="w-full">
              Bind Ingredient to Dish Recipe
            </Button>
          </form>
        </SurfaceCard>

        {/* Supplier Directory */}
        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Add Vendor / Supplier</h3>
          </div>
          <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
            <input
              type="text"
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="Supplier Business Name"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="tel"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              placeholder="Supplier Phone Number"
              className="h-10 w-full rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <Button type="submit" variant="outline" isLoading={busy} className="w-full">
              <Plus className="h-4 w-4 text-gold" />
              <span>Save Supplier</span>
            </Button>
          </form>
        </SurfaceCard>
      </div>

      {/* Purchase Order & Goods Received Note (GRN) */}
      <SurfaceCard surface="obsidian" className="space-y-4">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-4 w-4 text-gold" />
          <h3 className="font-display text-base font-semibold">
            Create Purchase Order & Post Goods Received (GRN)
          </h3>
        </div>
        <form onSubmit={handleCreateAndReceivePo} className="grid gap-3 text-xs sm:grid-cols-6">
          <select
            value={poSupplierId}
            onChange={(e) => setPoSupplierId(e.target.value as UUID)}
            required
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          >
            <option value="" disabled>
              Supplier
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={poItemId}
            onChange={(e) => setPoItemId(e.target.value as UUID)}
            required
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          >
            <option value="" disabled>
              Ingredient
            </option>
            {ingredients.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.purchaseUnit})
              </option>
            ))}
          </select>

          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={poQty}
            onChange={(e) => setPoQty(e.target.value)}
            placeholder="Purchase Qty"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <input
            type="number"
            step="0.01"
            min="0"
            required
            value={poPriceRupees}
            onChange={(e) => setPoPriceRupees(e.target.value)}
            placeholder="Unit Price (INR)"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <input
            type="text"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
            placeholder="Batch Code"
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
          />

          <div className="sm:col-span-6">
            <Button type="submit" variant="gold" isLoading={busy}>
              Receive Goods into Stock Ledger & Recalculate Cost
            </Button>
          </div>
        </form>

        {purchaseOrders.length > 0 && (
          <div className="mt-4 divide-y divide-obsidian-border border-t border-obsidian-border pt-3 text-xs">
            {purchaseOrders.map((po) => (
              <div key={po.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-mono font-bold text-white">{po.poNumber}</span>
                  <span className="ml-2 text-stone-light">• {po.supplierName}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-gold">
                    {formatINR(toPaise(po.totalPaise))}
                  </span>
                  <StatusBadge tone="emerald">{po.status}</StatusBadge>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}