'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Clock,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatINR, type Paise, type UUID } from '@restaurant-os/types';
import { Button, EmptyState, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import { dismissAiInsightAction, runAdvisoryAiAnalysisAction } from './actions';

export function AiInsightsClient({
  insights,
  forecasts,
  peakWindow,
  topDemandItems,
}: {
  insights: Array<{
    id: UUID;
    category: string;
    title: string;
    recommendationSummary: string;
    confidenceScore: number;
    generatedAt: string;
  }>;
  forecasts: Array<{
    date: string;
    predictedOrders: number;
    predictedRevenueRupees: number;
    predictedRevenuePaise: Paise;
  }>;
  peakWindow: { start: number; end: number } | null;
  topDemandItems: Array<{
    menu_item_id: string;
    name: string;
    projected_daily_portions: number;
  }>;
}) {
  const [running, setRunning] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleRunAnalysis() {
    setRunning(true);
    setErrorMsg(null);
    const res = await runAdvisoryAiAnalysisAction();
    setRunning(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to run advisory analysis');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <StatusBadge tone="gold">Advisory Intelligence • Human-in-the-Loop</StatusBadge>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            AI Demand Forecasting, Menu Engineering & Waste Advisor
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-stone-light">
            <ShieldAlert className="h-3.5 w-3.5 text-gold" />
            <span>
              Advisory mode enforced: AI generates recommendations only and never modifies financial or inventory ledgers autonomously.
            </span>
          </p>
        </div>

        <Button type="button" variant="gold" isLoading={running} onClick={handleRunAnalysis}>
          <Sparkles className="h-4 w-4" />
          <span>Generate Fresh AI Report</span>
        </Button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      {/* 7-Day Sales Forecast Chart & Peak Hour / Dish Demand Panel */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SurfaceCard surface="obsidian" className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-gold" />
              <h3 className="font-display text-base font-semibold">
                7-Day Revenue & Order Demand Forecast (INR)
              </h3>
            </div>
            {peakWindow && (
              <StatusBadge tone="amber">
                <Clock className="h-3 w-3" />
                <span>
                  Peak Rush: {String(peakWindow.start).padStart(2, '0')}:00–
                  {String(peakWindow.end).padStart(2, '0')}:00
                </span>
              </StatusBadge>
            )}
          </div>

          {forecasts.length === 0 ? (
            <p className="py-12 text-center text-xs text-stone">
              Click &ldquo;Generate Fresh AI Report&rdquo; to compute 7-day projections.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecasts}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2E2B27" />
                  <XAxis dataKey="date" stroke="#77736C" fontSize={11} />
                  <YAxis stroke="#77736C" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1A1918',
                      borderColor: '#2E2B27',
                      borderRadius: '12px',
                      color: '#FFFFFF',
                    }}
                  />
                  <Bar
                    dataKey="predictedRevenueRupees"
                    name="Predicted Sales (INR)"
                    fill="#C6A15B"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-4">
          <h3 className="font-display text-base font-semibold text-gold">
            Predicted Daily Dish Demand
          </h3>
          {topDemandItems.length === 0 ? (
            <p className="text-xs text-stone">
              Run analysis after recording orders to view item-level prep projections.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {topDemandItems.map((item) => (
                <div
                  key={item.menu_item_id}
                  className="flex items-center justify-between rounded-xl border border-obsidian-border bg-obsidian p-3"
                >
                  <span className="font-medium text-white">{item.name}</span>
                  <StatusBadge tone="gold">{item.projected_daily_portions} / day</StatusBadge>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Actionable Advisory Cards */}
      {insights.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No active advisory insights"
          description="Run the AI Intelligence engine above to analyze sales trends, peak hours, wastage, and stock replenishment needs."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {insights.map((insight) => {
            const actionHref =
              insight.category === 'inventory'
                ? '/admin/procurement'
                : insight.category === 'waste'
                  ? '/admin/inventory'
                  : insight.category === 'menu_engineering'
                    ? '/admin/menu'
                    : '/admin/analytics';

            return (
              <SurfaceCard
                key={insight.id}
                surface="obsidian"
                className="flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <StatusBadge tone="gold">
                      {insight.category.replace(/_/g, ' ').toUpperCase()}
                    </StatusBadge>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-stone">
                        Confidence: {Math.round(insight.confidenceScore * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => dismissAiInsightAction(insight.id)}
                        title="Dismiss recommendation"
                        className="rounded-lg p-1 text-stone hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="font-display text-base font-bold text-white">{insight.title}</h4>
                  <p className="text-xs leading-relaxed text-stone-light">
                    {insight.recommendationSummary}
                  </p>
                </div>

                <div className="border-t border-obsidian-border pt-3">
                  <Link
                    href={actionHref}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline"
                  >
                    <span>Review in Module</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}