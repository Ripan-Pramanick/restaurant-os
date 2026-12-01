import { calculateBranchProfitAndLossPaise } from '@restaurant-os/business-logic';
import { toPaise } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { AnalyticsReportsClient } from './AnalyticsReportsClient';

export default async function FinancialAnalyticsPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  // Refresh today's daily sales summary rollup
  await supabase.rpc('refresh_daily_sales_summary', {
    p_tenant_id: ctx.tenantId,
    p_branch_id: branchId,
  });

  const [{ data: summaries }, { data: expenses }, { data: channelOrders }] = await Promise.all([
    supabase
      .from('daily_sales_summaries')
      .select('summary_date, total_orders, gross_sales_paise, discounts_paise, taxes_paise, net_sales_paise, refunds_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .order('summary_date', { ascending: true })
      .limit(14),
    supabase
      .from('branch_expenses')
      .select('id, category, title, vendor_name, amount_paise, expense_date')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .order('expense_date', { ascending: false })
      .limit(25),
    supabase
      .from('orders')
      .select('channel, total_paise')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .neq('status', 'cancelled'),
  ]);

  const grossTotal = (summaries ?? []).reduce((a, s) => a + Number(s.gross_sales_paise ?? 0), 0);
  const discountTotal = (summaries ?? []).reduce((a, s) => a + Number(s.discounts_paise ?? 0), 0);
  const taxTotal = (summaries ?? []).reduce((a, s) => a + Number(s.taxes_paise ?? 0), 0);
  const refundTotal = (summaries ?? []).reduce((a, s) => a + Number(s.refunds_paise ?? 0), 0);
  const expenseTotal = (expenses ?? []).reduce((a, e) => a + Number(e.amount_paise ?? 0), 0);

  const pnl = calculateBranchProfitAndLossPaise({
    grossSalesPaise: toPaise(grossTotal),
    discountsPaise: toPaise(discountTotal),
    taxesCollectedPaise: toPaise(taxTotal),
    refundsPaise: toPaise(refundTotal),
    operatingExpensesPaise: toPaise(expenseTotal),
  });

  const channelTotals = new Map<string, number>();
  for (const o of channelOrders ?? []) {
    const ch = o.channel as string;
    channelTotals.set(ch, (channelTotals.get(ch) ?? 0) + Number(o.total_paise ?? 0));
  }

  return (
    <AnalyticsReportsClient
      pnl={pnl}
      dailySeries={(summaries ?? []).map((s) => ({
        date: (s.summary_date as string).slice(5),
        netSalesRupees: Math.round(Number(s.net_sales_paise ?? 0) / 100),
        orders: Number(s.total_orders ?? 0),
      }))}
      channelBreakdown={Array.from(channelTotals.entries()).map(([channel, paise]) => ({
        channel,
        revenuePaise: toPaise(paise),
      }))}
      expenses={(expenses ?? []).map((e) => ({
        id: e.id as string,
        category: e.category as string,
        title: e.title as string,
        vendorName: (e.vendor_name as string | null) ?? null,
        amountPaise: toPaise(Number(e.amount_paise ?? 0)),
        expenseDate: e.expense_date as string,
      }))}
    />
  );
}