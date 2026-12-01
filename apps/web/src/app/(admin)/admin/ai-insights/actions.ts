'use server';

import { revalidatePath } from 'next/cache';
import { generateBranchAdvisoryAiReport } from '@restaurant-os/business-logic';
import type { UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';

export async function runAdvisoryAiAnalysisAction(): Promise<{
  ok: boolean;
  insightsGenerated?: number;
  error?: string;
}> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    const report = await generateBranchAdvisoryAiReport(supabase, ctx, branchId);
    revalidatePath('/admin/ai-insights');
    return { ok: true, insightsGenerated: report.insightsGenerated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to generate AI advisory report',
    };
  }
}

export async function dismissAiInsightAction(
  insightId: UUID
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase, ctx } = await getServerSupabaseAndContext();
    const branchId = await resolveActiveBranchId(supabase, ctx);

    const { error } = await supabase.rpc('dismiss_ai_insight', {
      p_tenant_id: ctx.tenantId,
      p_branch_id: branchId,
      p_insight_id: insightId,
      p_actor_user_id: ctx.userId,
    });

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath('/admin/ai-insights');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to dismiss insight',
    };
  }
}