'use server';

import { revalidatePath } from 'next/cache';
import {
  createInventoryItem,
  createPurchaseOrder,
  createSupplier,
  receivePurchaseOrderGoods,
  recordStockAdjustment,
  saveMenuItemRecipe,
} from '@restaurant-os/inventory-engine';
import { rupeesToPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export interface InventoryActionResponse<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function createInventoryItemAction(input: {
  sku: string;
  name: string;
  category: string;
  baseUnit: 'g' | 'ml' | 'pcs';
  purchaseUnit: string;
  unitConversionFactor: number;
  reorderLevelBaseQty: number;
  costPerPurchaseUnitRupees: number;
  isPerishable: boolean;
}): Promise<InventoryActionResponse<{ inventoryItemId: UUID }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    const res = await createInventoryItem(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      sku: input.sku,
      name: input.name,
      category: input.category,
      baseUnit: input.baseUnit,
      purchaseUnit: input.purchaseUnit,
      unitConversionFactor: input.unitConversionFactor,
      reorderLevelBaseQty: input.reorderLevelBaseQty,
      initialCostPerPurchaseUnitPaise: rupeesToPaise(input.costPerPurchaseUnitRupees),
      isPerishable: input.isPerishable,
    });

    revalidatePath('/admin/inventory');
    revalidatePath('/admin/procurement');
    return { ok: true, data: res };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to create inventory item',
    };
  }
}

export async function recordStockAdjustmentAction(input: {
  inventoryItemId: UUID;
  movementType: 'wastage' | 'manual_adjustment';
  quantityDeltaBase: number;
  notes: string;
}): Promise<InventoryActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await recordStockAdjustment(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      inventoryItemId: input.inventoryItemId,
      idempotencyKey: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      movementType: input.movementType,
      quantityDeltaBase: input.quantityDeltaBase,
      notes: input.notes,
    });

    revalidatePath('/admin/inventory');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to record stock movement',
    };
  }
}

export async function saveRecipeAction(input: {
  menuItemId: UUID;
  yieldPortions: number;
  ingredients: Array<{
    inventoryItemId: UUID;
    quantityBaseRequired: number;
    wastageFactorBps: number;
  }>;
}): Promise<InventoryActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    await saveMenuItemRecipe(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      menuItemId: input.menuItemId,
      yieldPortions: input.yieldPortions,
      ingredients: input.ingredients,
    });

    revalidatePath('/admin/procurement');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save recipe',
    };
  }
}

export async function createSupplierAction(input: {
  name: string;
  contactPerson?: string;
  phone?: string;
  gstin?: string;
}): Promise<InventoryActionResponse> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    await createSupplier(supabase, ctx, {
      tenantId: ctx.tenantId,
      name: input.name,
      ...(input.contactPerson ? { contactPerson: input.contactPerson } : {}),
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.gstin ? { gstin: input.gstin } : {}),
      paymentTermsDays: 15,
    });

    revalidatePath('/admin/procurement');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to create supplier',
    };
  }
}

export async function createAndReceivePurchaseOrderAction(input: {
  supplierId: UUID;
  inventoryItemId: UUID;
  orderedPurchaseQty: number;
  unitPriceRupees: number;
  batchCode?: string;
  expiresAt?: string;
  receiveImmediately: boolean;
}): Promise<InventoryActionResponse<{ poNumber: string }>> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    const po = await createPurchaseOrder(supabase, ctx, {
      tenantId: ctx.tenantId,
      branchId,
      supplierId: input.supplierId,
      items: [
        {
          inventoryItemId: input.inventoryItemId,
          orderedPurchaseQty: input.orderedPurchaseQty,
          unitPricePaise: rupeesToPaise(input.unitPriceRupees),
          taxRateBps: 0,
        },
      ],
    });

    if (input.receiveImmediately) {
      const { data: poItems } = await supabase
        .from('purchase_order_items')
        .select('id')
        .eq('purchase_order_id', po.purchaseOrderId)
        .limit(1);

      const firstItem = poItems?.[0];
      if (firstItem) {
        await receivePurchaseOrderGoods(supabase, ctx, {
          tenantId: ctx.tenantId,
          branchId,
          purchaseOrderId: po.purchaseOrderId,
          idempotencyKey: `grn-${po.purchaseOrderId}-${Date.now()}`,
          receipts: [
            {
              purchaseOrderItemId: firstItem.id as UUID,
              receivedPurchaseQty: input.orderedPurchaseQty,
              ...(input.batchCode ? { batchCode: input.batchCode } : {}),
              ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
            },
          ],
        });
      }
    }

    revalidatePath('/admin/inventory');
    revalidatePath('/admin/procurement');
    return { ok: true, data: { poNumber: po.poNumber } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Purchase order failed',
    };
  }
}