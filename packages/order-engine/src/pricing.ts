import { toPaise, type KitchenStationType, type Paise, type UUID } from '@restaurant-os/types';

export interface PricedLineInput {
  menuItemId: UUID;
  itemName: string;
  kitchenStation: KitchenStationType;
  quantity: number;
  unitPricePaise: Paise;
  modifiersTotalPaise: Paise;
  taxRateBps: number;
}

export interface ComputedOrderBreakdown {
  lines: Array<{
    menuItemId: UUID;
    itemName: string;
    kitchenStation: KitchenStationType;
    quantity: number;
    lineSubtotalPaise: Paise;
    lineTaxPaise: Paise;
    lineTotalPaise: Paise;
  }>;
  subtotalPaise: Paise;
  serviceChargePaise: Paise;
  taxTotalPaise: Paise;
  grandTotalPaise: Paise;
}

/**
 * Pure integer paise calculation matching PostgreSQL `submit_customer_qr_order`
 * rounding semantics (`ROUND((subtotal * bps) / 10000)`).
 */
export function calculateOrderTotalsPaise(
  items: PricedLineInput[],
  serviceChargeBps: number
): ComputedOrderBreakdown {
  let subtotal = 0;
  let taxTotal = 0;

  const lines = items.map((item) => {
    const lineSubtotal = (item.unitPricePaise + item.modifiersTotalPaise) * item.quantity;
    const lineTax = Math.round((lineSubtotal * item.taxRateBps) / 10000);
    const lineTotal = lineSubtotal + lineTax;

    subtotal += lineSubtotal;
    taxTotal += lineTax;

    return {
      menuItemId: item.menuItemId,
      itemName: item.itemName,
      kitchenStation: item.kitchenStation,
      quantity: item.quantity,
      lineSubtotalPaise: toPaise(lineSubtotal),
      lineTaxPaise: toPaise(lineTax),
      lineTotalPaise: toPaise(lineTotal),
    };
  });

  const serviceCharge = Math.round((subtotal * serviceChargeBps) / 10000);
  const grandTotal = subtotal + serviceCharge + taxTotal;

  return {
    lines,
    subtotalPaise: toPaise(subtotal),
    serviceChargePaise: toPaise(serviceCharge),
    taxTotalPaise: toPaise(taxTotal),
    grandTotalPaise: toPaise(grandTotal),
  };
}

/**
 * Groups order items by target kitchen station so KDS displays only relevant items per station.
 */
export function groupItemsByKitchenStation<T extends { kitchenStation: KitchenStationType }>(
  items: T[]
): Map<KitchenStationType, T[]> {
  const grouped = new Map<KitchenStationType, T[]>();
  for (const item of items) {
    const existing = grouped.get(item.kitchenStation);
    if (existing) {
      existing.push(item);
    } else {
      grouped.set(item.kitchenStation, [item]);
    }
  }
  return grouped;
}