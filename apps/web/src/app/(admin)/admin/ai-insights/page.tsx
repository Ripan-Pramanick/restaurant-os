import { toPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { AiInsightsClient } from './AiInsightsClient';

export default async function AiInsightsPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [{ data: insights }, { data: forecasts }] = await Promise.all([
    supabase
      .from('ai_insights')
      .select('id, category, title, recommendation_summary, confidence_score, generated_at')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('is_dismissed', false)
      .order('generated_at', { ascending: false })
      .limit(12),
    supabase
      .from('ai_forecasts')
      .select(
        'forecast_date, predicted_orders, predicted_revenue_paise, peak_hour_start, peak_hour_end, item_demand_predictions'
      )
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .gte('forecast_date', todayIso)
      .order('forecast_date', { ascending: true })
      .limit(7),
  ]);

  const firstForecast = forecasts?.[0];
  const demandItems = Array.isArray(firstForecast?.item_demand_predictions)
    ? (firstForecast.item_demand_predictions as Array<{
        menu_item_id: string;
        name: string;
        projected_daily_portions: number;
      }>)
    : [];

  return (
    <AiInsightsClient
      insights={(insights ?? []).map((i) => ({
        id: i.id as UUID,
        category: i.category as string,
        title: i.title as string,
        recommendationSummary: i.recommendation_summary as string,
        confidenceScore: Number(i.confidence_score ?? 0.85),
        generatedAt: i.generated_at as string,
      }))}
      forecasts={(forecasts ?? []).map((f) => ({
        date: (f.forecast_date as string).slice(5),
        predictedOrders: Number(f.predicted_orders ?? 0),
        predictedRevenueRupees: Math.round(Number(f.predicted_revenue_paise ?? 0) / 100),
        predictedRevenuePaise: toPaise(Number(f.predicted_revenue_paise ?? 0)),
      }))}
      peakWindow={
        firstForecast
          ? {
              start: Number(firstForecast.peak_hour_start ?? 19),
              end: Number(firstForecast.peak_hour_end ?? 21),
            }
          : null
      }
      topDemandItems={demandItems}
    />
  );
}