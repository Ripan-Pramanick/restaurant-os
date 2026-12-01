import { listBranchKitchenTickets } from '@restaurant-os/order-engine';
import { getKitchenServerContext, resolveKitchenBranchId } from '@/lib/server-context';
import { KitchenDisplayBoard } from './KitchenDisplayBoard';

export const dynamic = 'force-dynamic';

export default async function KitchenDisplayPage() {
  const { supabase, ctx } = await getKitchenServerContext();
  const branchId = await resolveKitchenBranchId(supabase, ctx);

  const canManageAllStations =
    ctx.isPlatformAdmin || ctx.permissions.includes('kitchen:manage_all');

  const initialTickets = await listBranchKitchenTickets(
    supabase,
    ctx,
    branchId,
    canManageAllStations ? 'all' : (ctx.allowedStationTypes[0] ?? 'hot_kitchen')
  );

  const { data: branch } = await supabase
    .from('branches')
    .select('name')
    .eq('id', branchId)
    .single();

  return (
    <KitchenDisplayBoard
      tenantName={ctx.tenantName}
      branchId={branchId}
      branchName={branch?.name ?? 'Main Kitchen'}
      canManageAllStations={canManageAllStations}
      allowedStations={ctx.allowedStationTypes}
      initialTickets={initialTickets}
    />
  );
}