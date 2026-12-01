import { getTenantMenuCatalog } from '@restaurant-os/business-logic';
import { getServerSupabaseAndContext } from '@/lib/server-context';
import { MenuStudioClient } from './MenuStudioClient';

export default async function MenuStudioPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const catalog = await getTenantMenuCatalog(supabase, ctx);

  const { data: imgRows } = await supabase
    .from('menu_items')
    .select('id, image_url')
    .eq('tenant_id', ctx.tenantId);
  const imageMap = new Map((imgRows ?? []).map((r) => [r.id, r.image_url]));
  const itemsWithImages = (catalog.items).map((it) => ({ ...it, imageUrl: imageMap.get(it.id) ?? null }));

  return (
    <MenuStudioClient
      initialCategories={catalog.categories}
      initialItems={itemsWithImages}
    />
  );
}