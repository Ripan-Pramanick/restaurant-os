import { z } from 'zod';

const uuid = z.string().uuid('Invalid UUID');

export const baseUnitSchema = z.enum(['g', 'ml', 'pcs']);

export const createInventoryItemSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  sku: z.string().min(2).max(40).toUpperCase(),
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(60).default('General'),
  baseUnit: baseUnitSchema,
  purchaseUnit: z.string().min(1).max(20),
  unitConversionFactor: z.number().positive(),
  reorderLevelBaseQty: z.number().min(0).default(0),
  initialCostPerPurchaseUnitPaise: z.number().int().min(0).default(0),
  isPerishable: z.boolean().default(false),
});

export type CreateInventoryItemInput = z.infer<typeof createInventoryItemSchema>;

export const upsertRecipeSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  menuItemId: uuid,
  variantId: uuid.optional(),
  yieldPortions: z.number().positive().default(1),
  notes: z.string().max(300).optional(),
  ingredients: z
    .array(
      z.object({
        inventoryItemId: uuid,
        quantityBaseRequired: z.number().positive(),
        wastageFactorBps: z.number().int().min(0).max(5000).default(0),
      })
    )
    .min(1),
});

export type UpsertRecipeInput = z.infer<typeof upsertRecipeSchema>;

export const createSupplierSchema = z.object({
  tenantId: uuid,
  name: z.string().min(2).max(120),
  contactPerson: z.string().max(100).optional(),
  phone: z.string().min(8).max(20).optional(),
  email: z.string().email().optional().or(z.literal('')),
  gstin: z.string().max(20).optional(),
  address: z.string().max(250).optional(),
  paymentTermsDays: z.number().int().min(0).max(180).default(15),
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;

export const createPurchaseOrderSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  supplierId: uuid,
  expectedDeliveryDate: z.string().optional(),
  items: z
    .array(
      z.object({
        inventoryItemId: uuid,
        orderedPurchaseQty: z.number().positive(),
        unitPricePaise: z.number().int().min(0),
        taxRateBps: z.number().int().min(0).max(2800).default(0),
      })
    )
    .min(1),
});

export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;

export const receiveGoodsSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  purchaseOrderId: uuid,
  idempotencyKey: z.string().min(8).max(128),
  receipts: z
    .array(
      z.object({
        purchaseOrderItemId: uuid,
        receivedPurchaseQty: z.number().positive(),
        batchCode: z.string().max(60).optional(),
        expiresAt: z.string().optional(),
      })
    )
    .min(1),
});

export type ReceiveGoodsInput = z.infer<typeof receiveGoodsSchema>;

export const stockAdjustmentSchema = z.object({
  tenantId: uuid,
  branchId: uuid,
  inventoryItemId: uuid,
  idempotencyKey: z.string().min(8).max(128),
  movementType: z.enum(['wastage', 'manual_adjustment']),
  quantityDeltaBase: z.number().refine((v) => v !== 0, 'Delta cannot be zero'),
  notes: z.string().min(3).max(240),
});

export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;