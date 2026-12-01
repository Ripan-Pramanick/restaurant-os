import { toPaise, type Paise } from '@restaurant-os/types';

/**
 * Converts a purchase quantity (e.g., 2.5 kg) into canonical base units (e.g., 2500 g).
 */
export function purchaseQtyToBaseQty(
  purchaseQty: number,
  unitConversionFactor: number
): number {
  if (purchaseQty < 0 || unitConversionFactor <= 0) {
    throw new Error('Purchase quantity and conversion factor must be positive.');
  }
  return Math.round(purchaseQty * unitConversionFactor * 1000) / 1000;
}

/**
 * Computes required base ingredient quantity for a sold order line,
 * factoring recipe yield portions and prep/trim wastage basis points.
 */
export function calculateRecipeConsumptionBaseQty(params: {
  quantityBaseRequired: number;
  yieldPortions: number;
  soldQuantity: number;
  wastageFactorBps: number;
}): number {
  if (params.yieldPortions <= 0 || params.soldQuantity <= 0) {
    return 0;
  }
  const raw =
    (params.quantityBaseRequired / params.yieldPortions) *
    params.soldQuantity *
    (1 + params.wastageFactorBps / 10000);
  return Math.round(raw * 1000) / 1000;
}

/**
 * Recalculates integer paise weighted average cost per base unit upon Goods Receipt.
 */
export function calculateWeightedAverageCostPaise(params: {
  existingBaseQty: number;
  existingUnitCostPaise: Paise;
  receivedBaseQty: number;
  receivedUnitCostPaise: Paise;
}): Paise {
  const safeExisting = Math.max(0, params.existingBaseQty);
  const totalQty = safeExisting + params.receivedBaseQty;
  if (totalQty <= 0) {
    return params.receivedUnitCostPaise;
  }
  const totalValue =
    safeExisting * params.existingUnitCostPaise +
    params.receivedBaseQty * params.receivedUnitCostPaise;
  return toPaise(Math.round(totalValue / totalQty));
}

/**
 * Computes stock valuation in integer paise.
 */
export function calculateStockValuationPaise(
  currentBaseQty: number,
  weightedAvgCostPaise: Paise
): Paise {
  return toPaise(Math.round(currentBaseQty * weightedAvgCostPaise));
}

/**
 * Deterministic idempotency key for order recipe consumption so retries never double-deduct.
 */
export function buildOrderConsumptionIdempotencyKey(
  orderId: string,
  orderItemId: string,
  recipeIngredientId: string
): string {
  return `order-consume:${orderId}:${orderItemId}:${recipeIngredientId}`;
}