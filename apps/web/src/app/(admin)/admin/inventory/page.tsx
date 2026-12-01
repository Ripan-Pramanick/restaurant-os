import {
  listBranchInventoryBalances,
  listRecentStockMovements,
} from '@restaurant-os/inventory-engine';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { InventoryClient } from './InventoryClient';

export default async function InventoryLedgerPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);

  const [balances, movements] = await Promise.all([
    listBranchInventoryBalances(supabase, ctx, branchId),
    listRecentStockMovements(supabase, ctx, branchId),
  ]);

  return <InventoryClient balances={balances} movements={movements} />;
}