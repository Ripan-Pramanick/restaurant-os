import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import { toPaise, type Paise, type TenantContext, type UUID } from '@restaurant-os/types';
import {
  createInventoryItemSchema,
  createPurchaseOrderSchema,
  createSupplierSchema,
  receiveGoodsSchema,
  stockAdjustmentSchema,
  upsertRecipeSchema,
  type CreateInventoryItemInput,
  type CreatePurchaseOrderInput,
  type CreateSupplierInput,
  type ReceiveGoodsInput,
  type StockAdjustmentInput,
  type UpsertRecipeInput,
} from '@restaurant-os/validation';

export interface InventoryBalanceView {
  id: UUID;
  sku: string;
  name: string;
  category: string;
  baseUnit: 'g' | 'ml' | 'pcs';
  purchaseUnit: string;
  unitConversionFactor: number;
  reorderLevelBaseQty: number;
  weightedAvgCostPaise: Paise;
  currentBaseQty: number;
  valuationPaise: Paise;
  isLowStock: boolean;
  isPerishable: boolean;
  nearestExpiryDate: string | null;
}

export interface StockMovementView {
  id: UUID;
  itemName: string;
  baseUnit: string;
  movementType: string;
  quantityDeltaBase: number;
  unitCostPaise: Paise;
  batchCode: string | null;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
}

export async function createInventoryItem(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateInventoryItemInput
): Promise<{ inventoryItemId: UUID }> {
  const input = createInventoryItemSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'inventory:manage');

  const baseUnitCostPaise = Math.round(
    input.initialCostPerPurchaseUnitPaise / input.unitConversionFactor
  );

  const { data, error } = await supabase
    .from('inventory_items')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      sku: input.sku,
      name: input.name,
      category: input.category,
      base_unit: input.baseUnit,
      purchase_unit: input.purchaseUnit,
      unit_conversion_factor: input.unitConversionFactor,
      reorder_level_base_qty: input.reorderLevelBaseQty,
      weighted_avg_cost_paise: baseUnitCostPaise,
      is_perishable: input.isPerishable,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create inventory item: ${error?.message ?? 'Unknown error'}`);
  }

  return { inventoryItemId: data.id as UUID };
}

export async function listBranchInventoryBalances(
  supabase: SupabaseClient,
  ctx: TenantContext,
  branchId: UUID
): Promise<InventoryBalanceView[]> {
  assertBranchAccess(ctx, branchId);
  assertPermission(ctx, 'inventory:read');

  const { data, error } = await supabase
    .from('inventory_stock_balances')
    .select('*')
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', branchId)
    .eq('is_active', true)
    .order('is_low_stock', { ascending: false })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to load inventory balances: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id as UUID,
    sku: row.sku as string,
    name: row.name as string,
    category: row.category as string,
    baseUnit: row.base_unit as 'g' | 'ml' | 'pcs',
    purchaseUnit: row.purchase_unit as string,
    unitConversionFactor: Number(row.unit_conversion_factor),
    reorderLevelBaseQty: Number(row.reorder_level_base_qty),
    weightedAvgCostPaise: toPaise(Number(row.weighted_avg_cost_paise ?? 0)),
    currentBaseQty: Number(row.current_base_qty ?? 0),
    valuationPaise: toPaise(Number(row.valuation_paise ?? 0)),
    isLowStock: Boolean(row.is_low_stock),
    isPerishable: Boolean(row.is_perishable),
    nearestExpiryDate: (row.nearest_expiry_date as string | null) ?? null,
  }));
}

export async function listRecentStockMovements(
  supabase: SupabaseClient,
  ctx: TenantContext,
  branchId: UUID
): Promise<StockMovementView[]> {
  assertBranchAccess(ctx, branchId);
  assertPermission(ctx, 'inventory:read');

  const { data, error } = await supabase
    .from('stock_movements')
    .select(
      `
      id,
      movement_type,
      quantity_delta_base,
      unit_cost_paise,
      batch_code,
      expires_at,
      notes,
      created_at,
      inventory_items!inner(name, base_unit)
    `
    )
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', branchId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(`Failed to load stock ledger: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const item = row.inventory_items as unknown as { name: string; base_unit: string };
    return {
      id: row.id as UUID,
      itemName: item?.name ?? 'Ingredient',
      baseUnit: item?.base_unit ?? 'g',
      movementType: row.movement_type as string,
      quantityDeltaBase: Number(row.quantity_delta_base),
      unitCostPaise: toPaise(Number(row.unit_cost_paise ?? 0)),
      batchCode: (row.batch_code as string | null) ?? null,
      expiresAt: (row.expires_at as string | null) ?? null,
      notes: (row.notes as string | null) ?? null,
      createdAt: row.created_at as string,
    };
  });
}

export async function saveMenuItemRecipe(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: UpsertRecipeInput
): Promise<{ recipeId: UUID }> {
  const input = upsertRecipeSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'inventory:manage');

  const { data: recipe, error: recipeErr } = await supabase
    .from('recipes')
    .upsert(
      {
        tenant_id: ctx.tenantId,
        menu_item_id: input.menuItemId,
        variant_id: input.variantId ?? null,
        yield_portions: input.yieldPortions,
        notes: input.notes ?? null,
      },
      { onConflict: 'menu_item_id,variant_id' }
    )
    .select('id')
    .single();

  if (recipeErr || !recipe) {
    throw new Error(`Failed to save recipe header: ${recipeErr?.message ?? 'Unknown error'}`);
  }

  // Replace branch recipe ingredients cleanly
  await supabase
    .from('recipe_ingredients')
    .delete()
    .eq('tenant_id', ctx.tenantId)
    .eq('branch_id', input.branchId)
    .eq('recipe_id', recipe.id);

  const { error: ingErr } = await supabase.from('recipe_ingredients').insert(
    input.ingredients.map((ing) => ({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      recipe_id: recipe.id,
      inventory_item_id: ing.inventoryItemId,
      quantity_base_required: ing.quantityBaseRequired,
      wastage_factor_bps: ing.wastageFactorBps,
    }))
  );

  if (ingErr) {
    throw new Error(`Failed to save recipe ingredients: ${ingErr.message}`);
  }

  return { recipeId: recipe.id as UUID };
}

export async function createSupplier(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateSupplierInput
): Promise<{ supplierId: UUID }> {
  const input = createSupplierSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertPermission(ctx, 'procurement:manage');

  const { data, error } = await supabase
    .from('suppliers')
    .insert({
      tenant_id: ctx.tenantId,
      name: input.name,
      contact_person: input.contactPerson ?? null,
      phone: input.phone ?? null,
      email: input.email || null,
      gstin: input.gstin ?? null,
      address: input.address ?? null,
      payment_terms_days: input.paymentTermsDays,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create supplier: ${error?.message ?? 'Unknown error'}`);
  }

  return { supplierId: data.id as UUID };
}

export async function createPurchaseOrder(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreatePurchaseOrderInput
): Promise<{ purchaseOrderId: UUID; poNumber: string }> {
  const input = createPurchaseOrderSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'procurement:manage');

  let subtotal = 0;
  let taxTotal = 0;
  const computedLines = input.items.map((item) => {
    const lineSub = Math.round(item.orderedPurchaseQty * item.unitPricePaise);
    const lineTax = Math.round((lineSub * item.taxRateBps) / 10000);
    subtotal += lineSub;
    taxTotal += lineTax;
    return {
      ...item,
      lineTotalPaise: lineSub + lineTax,
    };
  });

  const poNumber = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;

  const { data: po, error: poErr } = await supabase
    .from('purchase_orders')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      supplier_id: input.supplierId,
      po_number: poNumber,
      status: 'submitted',
      subtotal_paise: subtotal,
      tax_paise: taxTotal,
      total_paise: subtotal + taxTotal,
      expected_delivery_date: input.expectedDeliveryDate || null,
      created_by_user_id: ctx.userId,
    })
    .select('id')
    .single();

  if (poErr || !po) {
    throw new Error(`Failed to create purchase order: ${poErr?.message ?? 'Unknown error'}`);
  }

  const { error: lineErr } = await supabase.from('purchase_order_items').insert(
    computedLines.map((line) => ({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId,
      purchase_order_id: po.id,
      inventory_item_id: line.inventoryItemId,
      ordered_purchase_qty: line.orderedPurchaseQty,
      unit_price_paise: line.unitPricePaise,
      tax_rate_bps: line.taxRateBps,
      line_total_paise: line.lineTotalPaise,
    }))
  );

  if (lineErr) {
    throw new Error(`Failed to insert purchase order lines: ${lineErr.message}`);
  }

  return { purchaseOrderId: po.id as UUID, poNumber };
}

export async function receivePurchaseOrderGoods(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: ReceiveGoodsInput
): Promise<{ status: string }> {
  const input = receiveGoodsSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'procurement:manage');

  const { data, error } = await supabase.rpc('receive_purchase_order_goods', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_purchase_order_id: input.purchaseOrderId,
    p_idempotency_key: input.idempotencyKey,
    p_receipts: input.receipts,
    p_actor_user_id: ctx.userId,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to receive goods.');
  }

  return data as { status: string };
}

export async function recordStockAdjustment(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: StockAdjustmentInput
): Promise<void> {
  const input = stockAdjustmentSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) throw new Error('Tenant mismatch.');
  assertBranchAccess(ctx, input.branchId);
  assertPermission(ctx, 'inventory:manage');

  const { error } = await supabase.rpc('record_inventory_adjustment', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: input.branchId,
    p_inventory_item_id: input.inventoryItemId,
    p_idempotency_key: input.idempotencyKey,
    p_movement_type: input.movementType,
    p_quantity_delta_base: input.quantityDeltaBase,
    p_notes: input.notes,
    p_actor_user_id: ctx.userId,
  });

  if (error) {
    throw new Error(`Stock adjustment failed: ${error.message}`);
  }
}