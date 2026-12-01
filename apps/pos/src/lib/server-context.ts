import { cookies } from 'next/headers';
import { resolveTenantContext } from '@restaurant-os/auth';
import { createSupabaseServerClient } from '@restaurant-os/database';
import type { TenantContext, UUID } from '@restaurant-os/types';

export async function getPosServerContext() {
  const cookieStore = await cookies();
  const supabase = createSupabaseServerClient({
    getAll() {
      return cookieStore.getAll();
    },
    setAll(cookiesToSet) {
      try {
        cookiesToSet.forEach(({ name, value, options }) => {
          if (options) {
            cookieStore.set(name, value, options);
          } else {
            cookieStore.set(name, value);
          }
        });
      } catch {
        // Ignored inside read-only Server Component render
      }
    },
  });

  const ctx: TenantContext = await resolveTenantContext(supabase);
  return { supabase, ctx };
}

export async function resolvePosBranchId(
  supabase: Awaited<ReturnType<typeof getPosServerContext>>['supabase'],
  ctx: TenantContext
): Promise<UUID> {
  const cookieStore = await cookies();
  const preferred = cookieStore.get('ros_active_branch')?.value;

  let query = supabase
    .from('branches')
    .select('id')
    .eq('tenant_id', ctx.tenantId)
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  if (!ctx.allBranches && ctx.allowedBranchIds.length > 0) {
    query = query.in('id', ctx.allowedBranchIds);
  }

  const { data: branches, error } = await query;
  if (error || !branches || branches.length === 0) {
    throw new Error('No accessible branch found for POS operator.');
  }

  const matched = branches.find((b) => b.id === preferred);
  return (matched?.id ?? branches[0]?.id) as UUID;
}