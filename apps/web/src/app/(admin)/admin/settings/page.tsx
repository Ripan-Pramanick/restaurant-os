import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { SettingsClient } from './SettingsClient';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  const [
    { data: settings },
    { count: ordersCount },
    { count: ticketsCount },
    { count: paymentsCount },
    { count: sessionsCount },
  ] = await Promise.all([
    supabase
      .from('restaurant_settings')
      .select(
        'allow_cash_on_qr, allow_online_qr_payment, auto_accept_qr_orders, service_charge_bps, invoice_prefix'
      )
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .maybeSingle(),
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenantId),
    supabase
      .from('kitchen_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenantId),
    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenantId),
    supabase
      .from('table_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', ctx.tenantId),
  ]);

  return (
    <SettingsClient
      branchId={branchId}
      tenantName={ctx.tenantName}
      roleCode={ctx.roleCode}
      initialSettings={{
        allowCashOnQr: settings?.allow_cash_on_qr ?? true,
        allowOnlineQrPayment: settings?.allow_online_qr_payment ?? true,
        autoAcceptQrOrders: settings?.auto_accept_qr_orders ?? false,
        serviceChargeBps: Number(settings?.service_charge_bps ?? 0),
        invoicePrefix: settings?.invoice_prefix ?? 'INV',
      }}
      storageStats={{
        orders: ordersCount ?? 0,
        tickets: ticketsCount ?? 0,
        payments: paymentsCount ?? 0,
        sessions: sessionsCount ?? 0,
      }}
    />
  );
}