import { getServerSupabaseAndContext } from '@/lib/server-context';
import { TeamRolesClient } from './TeamRolesClient';

export default async function TeamAndBranchesPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();

  const [{ data: branches }, { data: roles }, { data: memberships }] = await Promise.all([
    supabase
      .from('branches')
      .select('id, code, name, city, state, is_active')
      .eq('tenant_id', ctx.tenantId)
      .order('created_at', { ascending: true }),
    supabase
      .from('roles')
      .select('id, code, name, description')
      .eq('tenant_id', ctx.tenantId)
      .order('created_at', { ascending: true }),
    supabase
      .from('memberships')
      .select(
        `
        id,
        all_branches,
        allowed_station_types,
        status,
        profiles!inner(full_name, email),
        roles!inner(name, code)
      `
      )
      .eq('tenant_id', ctx.tenantId),
  ]);

  return (
    <TeamRolesClient
      branches={branches ?? []}
      roles={roles ?? []}
      memberships={(memberships ?? []) as unknown as Array<{
        id: string;
        all_branches: boolean;
        allowed_station_types: string[];
        status: string;
        profiles: { full_name: string; email: string };
        roles: { name: string; code: string };
      }>}
    />
  );
}