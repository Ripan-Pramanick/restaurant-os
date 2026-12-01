import { listBranchTablesWithQr } from '@restaurant-os/business-logic';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { FloorPlanClient } from './FloorPlanClient';

export default async function FloorPlanPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const activeBranchId = await resolveActiveBranchId(supabase, ctx);
  const tables = await listBranchTablesWithQr(supabase, ctx, activeBranchId);

  return (
    <FloorPlanClient
      branchId={activeBranchId}
      restaurantName={ctx.tenantName}
      initialTables={tables}
    />
  );
}