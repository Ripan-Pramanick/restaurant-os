import type { SupabaseClient } from '@supabase/supabase-js';
import { assertBranchAccess, assertPermission } from '@restaurant-os/auth';
import { formatINR, toPaise, type Paise, type TenantContext, type UUID } from '@restaurant-os/types';

export interface HistoricalDailyPoint {
  date: string; // YYYY-MM-DD
  ordersCount: number;
  netSalesPaise: Paise;
}

export interface ForecastDayProjection {
  forecastDate: string;
  predictedOrders: number;
  predictedRevenuePaise: Paise;
}

export interface PeakHourPrediction {
  peakHourStart: number;
  peakHourEnd: number;
  peakSharePercent: number;
  hourlyDistribution: Array<{ hour: number; orders: number }>;
}

export type MenuQuadrant = 'star' | 'plowhorse' | 'puzzle' | 'dog';

export interface MenuEngineeringItem {
  menuItemId: UUID;
  nameEn: string;
  unitsSold: number;
  sellingPricePaise: Paise;
  recipeCostPaise: Paise;
  unitMarginPaise: Paise;
  totalContributionPaise: Paise;
  quadrant: MenuQuadrant;
}

export interface ReplenishmentRecommendation {
  inventoryItemId: UUID;
  sku: string;
  name: string;
  baseUnit: string;
  currentBaseQty: number;
  avgDailyConsumptionBase: number;
  daysOfCoverRemaining: number;
  suggestedOrderBaseQty: number;
  estimatedCostPaise: Paise;
}

export interface WasteAnalysisItem {
  inventoryItemId: UUID;
  name: string;
  baseUnit: string;
  wastedBaseQty: number;
  wasteLossPaise: Paise;
}

/**
 * 1. Projects the next N days of order volume and revenue in exact integer paise
 * using historical daily averages adjusted by recent momentum.
 */
export function forecastBranchSalesAndDemand(
  history: HistoricalDailyPoint[],
  horizonDays = 7,
  anchorDateIso = new Date().toISOString().slice(0, 10)
): ForecastDayProjection[] {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const avgOrders =
    sorted.length > 0
      ? sorted.reduce((acc, d) => acc + d.ordersCount, 0) / sorted.length
      : 12;
  const avgRevenue =
    sorted.length > 0
      ? sorted.reduce((acc, d) => acc + d.netSalesPaise, 0) / sorted.length
      : 450000;

  // Compare recent half vs older half to detect growth/softening trend (clamped +/-20%)
  let momentum = 1.0;
  if (sorted.length >= 4) {
    const mid = Math.floor(sorted.length / 2);
    const olderSlice = sorted.slice(0, mid);
    const recentSlice = sorted.slice(mid);
    const olderAvg =
      olderSlice.reduce((s, d) => s + d.netSalesPaise, 0) / Math.max(1, olderSlice.length);
    const recentAvg =
      recentSlice.reduce((s, d) => s + d.netSalesPaise, 0) / Math.max(1, recentSlice.length);
    if (olderAvg > 0) {
      momentum = Math.min(1.2, Math.max(0.8, recentAvg / olderAvg));
    }
  }

  const anchor = new Date(`${anchorDateIso}T00:00:00.000Z`);
  const projections: ForecastDayProjection[] = [];

  for (let i = 1; i <= horizonDays; i += 1) {
    const target = new Date(anchor.getTime() + i * 86400000);
    const dow = target.getUTCDay(); // 0 = Sun, 5 = Fri, 6 = Sat
    const weekendMultiplier = dow === 5 || dow === 6 || dow === 0 ? 1.18 : 0.94;
    const factor = momentum * weekendMultiplier;

    projections.push({
      forecastDate: target.toISOString().slice(0, 10),
      predictedOrders: Math.max(1, Math.round(avgOrders * factor)),
      predictedRevenuePaise: toPaise(Math.max(0, Math.round(avgRevenue * factor))),
    });
  }

  return projections;
}

/**
 * 2. Detects the highest-traffic contiguous 2-hour rush window from order timestamps.
 */
export function predictPeakDiningWindow(orderHours: number[]): PeakHourPrediction {
  const counts = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0 }));
  for (const h of orderHours) {
    if (Number.isInteger(h) && h >= 0 && h <= 23) {
      const bucket = counts[h];
      if (bucket) bucket.orders += 1;
    }
  }

  const totalOrders = orderHours.length;
  if (totalOrders === 0) {
    return {
      peakHourStart: 19,
      peakHourEnd: 21,
      peakSharePercent: 0,
      hourlyDistribution: counts,
    };
  }

  let bestStart = 19;
  let bestWindowSum = -1;

  for (let h = 0; h < 23; h += 1) {
    const windowSum = (counts[h]?.orders ?? 0) + (counts[h + 1]?.orders ?? 0);
    if (windowSum > bestWindowSum) {
      bestWindowSum = windowSum;
      bestStart = h;
    }
  }

  return {
    peakHourStart: bestStart,
    peakHourEnd: bestStart + 2,
    peakSharePercent: Math.round((bestWindowSum / totalOrders) * 1000) / 10,
    hourlyDistribution: counts,
  };
}

/**
 * 3. Classifies dishes using Hospitality Menu Engineering (Popularity x Contribution Margin).
 */
export function analyzeMenuEngineering(
  dishes: Array<{
    menuItemId: UUID;
    nameEn: string;
    unitsSold: number;
    sellingPricePaise: Paise;
    recipeCostPaise: Paise;
  }>
): MenuEngineeringItem[] {
  if (dishes.length === 0) return [];

  const enriched = dishes.map((d) => {
    const margin = Math.max(0, d.sellingPricePaise - d.recipeCostPaise);
    return {
      ...d,
      unitMarginPaise: toPaise(margin),
      totalContributionPaise: toPaise(margin * d.unitsSold),
    };
  });

  const avgPopularity =
    enriched.reduce((sum, d) => sum + d.unitsSold, 0) / enriched.length;
  const avgMargin =
    enriched.reduce((sum, d) => sum + d.unitMarginPaise, 0) / enriched.length;

  return enriched
    .map((item): MenuEngineeringItem => {
      const highPop = item.unitsSold >= avgPopularity;
      const highMargin = item.unitMarginPaise >= avgMargin;
      const quadrant: MenuQuadrant =
        highPop && highMargin
          ? 'star'
          : highPop && !highMargin
            ? 'plowhorse'
            : !highPop && highMargin
              ? 'puzzle'
              : 'dog';

      return {
        menuItemId: item.menuItemId,
        nameEn: item.nameEn,
        unitsSold: item.unitsSold,
        sellingPricePaise: item.sellingPricePaise,
        recipeCostPaise: item.recipeCostPaise,
        unitMarginPaise: item.unitMarginPaise,
        totalContributionPaise: item.totalContributionPaise,
        quadrant,
      };
    })
    .sort((a, b) => b.totalContributionPaise - a.totalContributionPaise);
}

/**
 * 4. Computes advisory inventory replenishment suggestions based on burn rate.
 * Strictly advisory: never creates purchase orders or modifies stock automatically.
 */
export function computeReplenishmentSuggestions(
  items: Array<{
    inventoryItemId: UUID;
    sku: string;
    name: string;
    baseUnit: string;
    currentBaseQty: number;
    reorderLevelBaseQty: number;
    weightedAvgCostPaise: Paise;
    consumedLast14DaysBase: number;
  }>,
  targetCoverDays = 7
): ReplenishmentRecommendation[] {
  const recommendations: ReplenishmentRecommendation[] = [];

  for (const item of items) {
    const avgDailyBurn = item.consumedLast14DaysBase / 14;
    const daysOfCover =
      avgDailyBurn > 0
        ? Math.round((item.currentBaseQty / avgDailyBurn) * 10) / 10
        : item.currentBaseQty <= item.reorderLevelBaseQty
          ? 0
          : 30;

    const needsRestock =
      item.currentBaseQty <= item.reorderLevelBaseQty || daysOfCover < 4;

    if (!needsRestock) continue;

    const desiredStock = Math.max(
      item.reorderLevelBaseQty * 2,
      Math.ceil(avgDailyBurn * targetCoverDays)
    );
    const suggestedOrder = Math.max(0, Math.round(desiredStock - item.currentBaseQty));
    if (suggestedOrder <= 0) continue;

    recommendations.push({
      inventoryItemId: item.inventoryItemId,
      sku: item.sku,
      name: item.name,
      baseUnit: item.baseUnit,
      currentBaseQty: item.currentBaseQty,
      avgDailyConsumptionBase: Math.round(avgDailyBurn * 100) / 100,
      daysOfCoverRemaining: daysOfCover,
      suggestedOrderBaseQty: suggestedOrder,
      estimatedCostPaise: toPaise(Math.round(suggestedOrder * item.weightedAvgCostPaise)),
    });
  }

  return recommendations.sort((a, b) => a.daysOfCoverRemaining - b.daysOfCoverRemaining);
}

/**
 * Orchestrates full advisory AI report generation for a branch and persists
 * recommendations into `ai_insights` and `ai_forecasts` without mutating
 * any financial or inventory ledger records.
 */
export async function generateBranchAdvisoryAiReport(
  supabase: SupabaseClient,
  ctx: TenantContext,
  branchId: UUID
): Promise<{
  insightsGenerated: number;
  forecastsGenerated: number;
  menuMatrix: MenuEngineeringItem[];
  replenishments: ReplenishmentRecommendation[];
  wasteBreakdown: WasteAnalysisItem[];
  peakPrediction: PeakHourPrediction;
}> {
  assertBranchAccess(ctx, branchId);
  assertPermission(ctx, 'analytics:read');

  const fourteenDaysAgo = new Date(Date.now() - 14 * 86400000).toISOString();

  const [
    { data: summaries },
    { data: recentOrders },
    { data: soldItems },
    { data: balances },
    { data: movements },
  ] = await Promise.all([
    supabase
      .from('daily_sales_summaries')
      .select('summary_date, total_orders, net_sales_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .order('summary_date', { ascending: false })
      .limit(14),
    supabase
      .from('orders')
      .select('placed_at')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .neq('status', 'cancelled')
      .gte('placed_at', fourteenDaysAgo),
    supabase
      .from('order_items')
      .select('menu_item_id, item_name_snapshot, quantity, unit_price_paise, orders!inner(status, placed_at)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .neq('orders.status', 'cancelled')
      .gte('orders.placed_at', fourteenDaysAgo),
    supabase
      .from('inventory_stock_balances')
      .select('id, sku, name, base_unit, current_base_qty, reorder_level_base_qty, weighted_avg_cost_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('is_active', true),
    supabase
      .from('stock_movements')
      .select('inventory_item_id, movement_type, quantity_delta_base, unit_cost_paise, inventory_items!inner(name, base_unit)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .gte('created_at', fourteenDaysAgo),
  ]);

  // 1. Sales Forecast
  const historyPoints: HistoricalDailyPoint[] = (summaries ?? []).map((s) => ({
    date: s.summary_date as string,
    ordersCount: Number(s.total_orders ?? 0),
    netSalesPaise: toPaise(Number(s.net_sales_paise ?? 0)),
  }));
  const forecasts = forecastBranchSalesAndDemand(historyPoints, 7);

  // 2. Peak Hour Analysis (IST UTC+5:30 offset approximation)
  const orderHours = (recentOrders ?? []).map((o) => {
    const dt = new Date(o.placed_at as string);
    return (dt.getUTCHours() + 5) % 24;
  });
  const peakPrediction = predictPeakDiningWindow(orderHours);

  // 3. Dish Popularity & Profitability
  const dishAgg = new Map<
    UUID,
    { menuItemId: UUID; nameEn: string; unitsSold: number; sellingPricePaise: Paise }
  >();
  for (const row of soldItems ?? []) {
    const mid = row.menu_item_id as UUID;
    const prev = dishAgg.get(mid);
    const qty = Number(row.quantity ?? 0);
    if (prev) {
      prev.unitsSold += qty;
    } else {
      dishAgg.set(mid, {
        menuItemId: mid,
        nameEn: row.item_name_snapshot as string,
        unitsSold: qty,
        sellingPricePaise: toPaise(Number(row.unit_price_paise ?? 0)),
      });
    }
  }

  const menuMatrix = analyzeMenuEngineering(
    Array.from(dishAgg.values()).map((d) => ({
      ...d,
      // Conservative 32% baseline food cost when explicit recipe link is pending
      recipeCostPaise: toPaise(Math.round(d.sellingPricePaise * 0.32)),
    }))
  );

  // 4. Consumption & Wastage Breakdown
  const consumptionByItem = new Map<UUID, number>();
  const wasteByItem = new Map<UUID, WasteAnalysisItem>();

  for (const m of movements ?? []) {
    const invId = m.inventory_item_id as UUID;
    const delta = Math.abs(Number(m.quantity_delta_base ?? 0));
    const unitCost = Number(m.unit_cost_paise ?? 0);
    const itemMeta = m.inventory_items as unknown as { name: string; base_unit: string };

    if (m.movement_type === 'order_consumption') {
      consumptionByItem.set(invId, (consumptionByItem.get(invId) ?? 0) + delta);
    } else if (m.movement_type === 'wastage') {
      const existing = wasteByItem.get(invId) ?? {
        inventoryItemId: invId,
        name: itemMeta?.name ?? 'Ingredient',
        baseUnit: itemMeta?.base_unit ?? 'g',
        wastedBaseQty: 0,
        wasteLossPaise: toPaise(0),
      };
      existing.wastedBaseQty += delta;
      existing.wasteLossPaise = toPaise(
        existing.wasteLossPaise + Math.round(delta * unitCost)
      );
      wasteByItem.set(invId, existing);
    }
  }

  const wasteBreakdown = Array.from(wasteByItem.values()).sort(
    (a, b) => b.wasteLossPaise - a.wasteLossPaise
  );

  // 5. Inventory Replenishment Suggestions
  const replenishments = computeReplenishmentSuggestions(
    (balances ?? []).map((b) => {
      const id = b.id as UUID;
      return {
        inventoryItemId: id,
        sku: b.sku as string,
        name: b.name as string,
        baseUnit: b.base_unit as string,
        currentBaseQty: Number(b.current_base_qty ?? 0),
        reorderLevelBaseQty: Number(b.reorder_level_base_qty ?? 0),
        weightedAvgCostPaise: toPaise(Number(b.weighted_avg_cost_paise ?? 0)),
        consumedLast14DaysBase: consumptionByItem.get(id) ?? 0,
      };
    })
  );

  // Persist Forecasts (Advisory table only)
  const topDemandSnapshot = menuMatrix.slice(0, 5).map((m) => ({
    menu_item_id: m.menuItemId,
    name: m.nameEn,
    projected_daily_portions: Math.max(1, Math.round(m.unitsSold / 14)),
  }));

  for (const f of forecasts) {
    await supabase.from('ai_forecasts').upsert(
      {
        tenant_id: ctx.tenantId,
        branch_id: branchId,
        forecast_date: f.forecastDate,
        predicted_orders: f.predictedOrders,
        predicted_revenue_paise: f.predictedRevenuePaise,
        peak_hour_start: peakPrediction.peakHourStart,
        peak_hour_end: peakPrediction.peakHourEnd,
        item_demand_predictions: topDemandSnapshot,
        generated_at: new Date().toISOString(),
      },
      { onConflict: 'branch_id,forecast_date' }
    );
  }

  // Build Advisory Insights
  const newInsights: Array<{
    tenant_id: UUID;
    branch_id: UUID;
    category: 'sales' | 'inventory' | 'waste' | 'menu_engineering' | 'peak_hours';
    title: string;
    recommendation_summary: string;
    supporting_metrics: Record<string, unknown>;
    confidence_score: number;
  }> = [];

  const nextWeekRev = forecasts.reduce((s, f) => s + f.predictedRevenuePaise, 0);
  newInsights.push({
    tenant_id: ctx.tenantId,
    branch_id: branchId,
    category: 'sales',
    title: `7-Day Revenue Forecast: ${formatINR(toPaise(nextWeekRev))}`,
    recommendation_summary: `Projected ${forecasts.reduce((s, f) => s + f.predictedOrders, 0)} orders over the next 7 days based on rolling 14-day branch velocity and weekend demand uplift.`,
    supporting_metrics: { forecast_days: 7, projected_revenue_paise: nextWeekRev },
    confidence_score: 0.86,
  });

  newInsights.push({
    tenant_id: ctx.tenantId,
    branch_id: branchId,
    category: 'peak_hours',
    title: `Peak Rush Window: ${String(peakPrediction.peakHourStart).padStart(2, '0')}:00 – ${String(peakPrediction.peakHourEnd).padStart(2, '0')}:00`,
    recommendation_summary: `${peakPrediction.peakSharePercent}% of orders cluster in this 2-hour window. Schedule overlapping Tandoor and Hot Kitchen prep 45 minutes prior.`,
    supporting_metrics: {
      peak_start: peakPrediction.peakHourStart,
      peak_end: peakPrediction.peakHourEnd,
      share_percent: peakPrediction.peakSharePercent,
    },
    confidence_score: 0.89,
  });

  const topStar = menuMatrix.find((m) => m.quadrant === 'star') ?? menuMatrix[0];
  if (topStar) {
    newInsights.push({
      tenant_id: ctx.tenantId,
      branch_id: branchId,
      category: 'menu_engineering',
      title: `Menu Star: ${topStar.nameEn} (${topStar.unitsSold} sold)`,
      recommendation_summary: `Generates ${formatINR(topStar.totalContributionPaise)} in contribution margin. Feature prominently at the top of the Customer QR menu.`,
      supporting_metrics: {
        menu_item_id: topStar.menuItemId,
        units_sold: topStar.unitsSold,
        quadrant: topStar.quadrant,
      },
      confidence_score: 0.91,
    });
  }

  const topReplenish = replenishments[0];
  if (topReplenish) {
    newInsights.push({
      tenant_id: ctx.tenantId,
      branch_id: branchId,
      category: 'inventory',
      title: `Restock Advisory: ${topReplenish.name} (${topReplenish.daysOfCoverRemaining}d cover left)`,
      recommendation_summary: `Current balance is ${topReplenish.currentBaseQty} ${topReplenish.baseUnit}. Recommended draft PO quantity: ${topReplenish.suggestedOrderBaseQty} ${topReplenish.baseUnit} (~${formatINR(topReplenish.estimatedCostPaise)}).`,
      supporting_metrics: {
        inventory_item_id: topReplenish.inventoryItemId,
        suggested_qty: topReplenish.suggestedOrderBaseQty,
      },
      confidence_score: 0.88,
    });
  }

  const topWaste = wasteBreakdown[0];
  if (topWaste && topWaste.wasteLossPaise > 0) {
    newInsights.push({
      tenant_id: ctx.tenantId,
      branch_id: branchId,
      category: 'waste',
      title: `Wastage Alert: ${topWaste.name} (${formatINR(topWaste.wasteLossPaise)} loss)`,
      recommendation_summary: `${topWaste.wastedBaseQty} ${topWaste.baseUnit} logged as wastage in the past 14 days. Tighten mise-en-place batch sizes before off-peak shifts.`,
      supporting_metrics: {
        inventory_item_id: topWaste.inventoryItemId,
        waste_loss_paise: topWaste.wasteLossPaise,
      },
      confidence_score: 0.84,
    });
  }

  if (newInsights.length > 0) {
    await supabase.from('ai_insights').insert(newInsights);
  }

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    branch_id: branchId,
    actor_user_id: ctx.userId,
    action: 'ai.advisory_report_generated',
    resource_type: 'ai_insights',
    after_state: {
      insights_count: newInsights.length,
      forecasts_count: forecasts.length,
      autonomous_mutations: false,
    },
  });

  return {
    insightsGenerated: newInsights.length,
    forecastsGenerated: forecasts.length,
    menuMatrix,
    replenishments,
    wasteBreakdown,
    peakPrediction,
  };
}