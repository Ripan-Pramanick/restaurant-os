import { formatINR, toPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext } from '@/lib/server-context';
import { CrmLoyaltyClient } from './CrmLoyaltyClient';

export default async function CrmAndLoyaltyPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();

  const [{ data: customers }, { data: rewards }, { data: coupons }] = await Promise.all([
    supabase
      .from('customers')
      .select(
        `
        id,
        full_name,
        phone,
        birth_date,
        referral_code,
        total_orders_count,
        lifetime_spend_paise,
        segment,
        loyalty_accounts(points_balance, tier)
      `
      )
      .eq('tenant_id', ctx.tenantId)
      .order('lifetime_spend_paise', { ascending: false })
      .limit(50),
    supabase
      .from('loyalty_rewards')
      .select('id, name, points_required, discount_paise, is_active')
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true)
      .order('points_required', { ascending: true }),
    supabase
      .from('coupons')
      .select('id, code, discount_paise, min_order_paise, is_birthday_only, is_active')
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
  ]);

  return (
    <CrmLoyaltyClient
      customers={(customers ?? []).map((c) => {
        const la = Array.isArray(c.loyalty_accounts) ? c.loyalty_accounts[0] : null;
        return {
          id: c.id as UUID,
          fullName: c.full_name as string,
          phone: c.phone as string,
          birthDate: (c.birth_date as string | null) ?? null,
          referralCode: c.referral_code as string,
          totalOrdersCount: Number(c.total_orders_count ?? 0),
          lifetimeSpendFormatted: formatINR(toPaise(Number(c.lifetime_spend_paise ?? 0))),
          segment: c.segment as string,
          pointsBalance: Number(la?.points_balance ?? 0),
          tier: (la?.tier as string | undefined) ?? 'bronze',
        };
      })}
      rewards={(rewards ?? []).map((r) => ({
        id: r.id as UUID,
        name: r.name as string,
        pointsRequired: Number(r.points_required),
        discountFormatted: formatINR(toPaise(Number(r.discount_paise ?? 0))),
      }))}
      coupons={(coupons ?? []).map((cp) => ({
        id: cp.id as UUID,
        code: cp.code as string,
        discountFormatted: formatINR(toPaise(Number(cp.discount_paise ?? 0))),
        minOrderFormatted: formatINR(toPaise(Number(cp.min_order_paise ?? 0))),
        isBirthdayOnly: Boolean(cp.is_birthday_only),
      }))}
    />
  );
}