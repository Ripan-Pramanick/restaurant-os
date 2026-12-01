import type { SupabaseClient } from '@supabase/supabase-js';
import { assertPermission } from '@restaurant-os/auth';
import type {
  DietaryType,
  KitchenStationType,
  Paise,
  TenantContext,
  UUID,
} from '@restaurant-os/types';
import {
  createMenuCategorySchema,
  createMenuItemSchema,
  toggleMenuItemAvailabilitySchema,
  type CreateMenuCategoryInput,
  type CreateMenuItemInput,
} from '@restaurant-os/validation';

export interface MenuCatalogItem {
  id: UUID;
  categoryId: UUID;
  categoryNameEn: string;
  nameEn: string;
  nameBn: string | null;
  nameHi: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  dietaryType: DietaryType;
  spiceLevel: number;
  basePricePaise: Paise;
  taxRateBps: number;
  kitchenStation: KitchenStationType;
  prepTimeMinutes: number;
  isAvailable: boolean;
  isFeatured: boolean;
  variantsCount: number;
  modifiersCount: number;
}

export async function createMenuCategory(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateMenuCategoryInput
): Promise<{ categoryId: UUID }> {
  const input = createMenuCategorySchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'menu:manage');

  const { data, error } = await supabase
    .from('menu_categories')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId ?? null,
      name_en: input.nameEn,
      name_bn: input.nameBn ?? null,
      name_hi: input.nameHi ?? null,
      description_en: input.descriptionEn ?? null,
      sort_order: input.sortOrder,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create menu category: ${error?.message ?? 'Unknown error'}`);
  }

  return { categoryId: data.id as UUID };
}

export async function createMenuItemWithOptions(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: CreateMenuItemInput
): Promise<{ menuItemId: UUID }> {
  const input = createMenuItemSchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'menu:manage');

  const { data: item, error: itemError } = await supabase
    .from('menu_items')
    .insert({
      tenant_id: ctx.tenantId,
      branch_id: input.branchId ?? null,
      category_id: input.categoryId,
      sku: input.sku ?? null,
      name_en: input.nameEn,
      name_bn: input.nameBn ?? null,
      name_hi: input.nameHi ?? null,
      description_en: input.descriptionEn ?? null,
      description_bn: input.descriptionBn ?? null,
      description_hi: input.descriptionHi ?? null,
      image_url: input.imageUrl || null,
      dietary_type: input.dietaryType,
      spice_level: input.spiceLevel,
      base_price_paise: input.basePricePaise,
      tax_rate_bps: input.taxRateBps,
      kitchen_station: input.kitchenStation,
      prep_time_minutes: input.prepTimeMinutes,
      is_available: input.isAvailable,
      is_featured: input.isFeatured,
    })
    .select('id')
    .single();

  if (itemError || !item) {
    throw new Error(`Failed to create menu item: ${itemError?.message ?? 'Unknown error'}`);
  }

  if (input.variants.length > 0) {
    const { error: varError } = await supabase.from('menu_variants').insert(
      input.variants.map((v, idx) => ({
        tenant_id: ctx.tenantId,
        menu_item_id: item.id,
        name_en: v.nameEn,
        name_bn: v.nameBn ?? null,
        name_hi: v.nameHi ?? null,
        price_paise: v.pricePaise,
        is_default: v.isDefault,
        sort_order: idx,
      }))
    );
    if (varError) {
      throw new Error(`Failed to attach dish variants: ${varError.message}`);
    }
  }

  for (let gIdx = 0; gIdx < input.modifierGroups.length; gIdx += 1) {
    const group = input.modifierGroups[gIdx];
    if (!group) continue;

    const { data: mod, error: modError } = await supabase
      .from('modifiers')
      .insert({
        tenant_id: ctx.tenantId,
        name_en: group.nameEn,
        name_bn: group.nameBn ?? null,
        name_hi: group.nameHi ?? null,
        is_required: group.isRequired,
        min_selections: group.minSelections,
        max_selections: group.maxSelections,
      })
      .select('id')
      .single();

    if (modError || !mod) {
      throw new Error(`Failed to create modifier group: ${modError?.message ?? 'Unknown error'}`);
    }

    await supabase.from('modifier_options').insert(
      group.options.map((opt, optIdx) => ({
        tenant_id: ctx.tenantId,
        modifier_id: mod.id,
        name_en: opt.nameEn,
        name_bn: opt.nameBn ?? null,
        name_hi: opt.nameHi ?? null,
        price_delta_paise: opt.priceDeltaPaise,
        sort_order: optIdx,
      }))
    );

    await supabase.from('menu_item_modifiers').insert({
      tenant_id: ctx.tenantId,
      menu_item_id: item.id,
      modifier_id: mod.id,
      sort_order: gIdx,
    });
  }

  await supabase.from('audit_logs').insert({
    tenant_id: ctx.tenantId,
    actor_user_id: ctx.userId,
    action: 'menu_item.created',
    resource_type: 'menu_item',
    resource_id: item.id,
    after_state: {
      name_en: input.nameEn,
      base_price_paise: input.basePricePaise,
      station: input.kitchenStation,
    },
  });

  return { menuItemId: item.id as UUID };
}

export async function toggleMenuItemAvailability(
  supabase: SupabaseClient,
  ctx: TenantContext,
  rawInput: { tenantId: UUID; menuItemId: UUID; isAvailable: boolean }
): Promise<void> {
  const input = toggleMenuItemAvailabilitySchema.parse(rawInput);
  if (input.tenantId !== ctx.tenantId) {
    throw new Error('Tenant mismatch.');
  }
  assertPermission(ctx, 'menu:manage');

  const { error } = await supabase
    .from('menu_items')
    .update({ is_available: input.isAvailable })
    .eq('tenant_id', ctx.tenantId)
    .eq('id', input.menuItemId);

  if (error) {
    throw new Error(`Failed to update item availability: ${error.message}`);
  }
}

export async function getTenantMenuCatalog(
  supabase: SupabaseClient,
  ctx: TenantContext
): Promise<{
  categories: Array<{ id: UUID; nameEn: string; nameBn: string | null; nameHi: string | null }>;
  items: MenuCatalogItem[];
}> {
  const [{ data: categories, error: catErr }, { data: items, error: itemErr }] = await Promise.all([
    supabase
      .from('menu_categories')
      .select('id, name_en, name_bn, name_hi')
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('menu_items')
      .select(
        `
        id,
        category_id,
        name_en,
        name_bn,
        name_hi,
        description_en,
        image_url,
        dietary_type,
        spice_level,
        base_price_paise,
        tax_rate_bps,
        kitchen_station,
        prep_time_minutes,
        is_available,
        is_featured,
        menu_categories!inner(name_en),
        menu_variants(id),
        menu_item_modifiers(modifier_id)
      `
      )
      .eq('tenant_id', ctx.tenantId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
  ]);

  if (catErr) throw new Error(`Failed to fetch categories: ${catErr.message}`);
  if (itemErr) throw new Error(`Failed to fetch menu items: ${itemErr.message}`);

  return {
    categories: (categories ?? []).map((c) => ({
      id: c.id as UUID,
      nameEn: c.name_en as string,
      nameBn: (c.name_bn as string | null) ?? null,
      nameHi: (c.name_hi as string | null) ?? null,
    })),
    items: (items ?? []).map((row) => {
      const catRel = row.menu_categories as unknown as { name_en: string };
      return {
        id: row.id as UUID,
        categoryId: row.category_id as UUID,
        categoryNameEn: catRel?.name_en ?? 'Uncategorized',
        nameEn: row.name_en as string,
        nameBn: (row.name_bn as string | null) ?? null,
        nameHi: (row.name_hi as string | null) ?? null,
        descriptionEn: (row.description_en as string | null) ?? null,
        imageUrl: (row.image_url as string | null) ?? null,
        dietaryType: row.dietary_type as DietaryType,
        spiceLevel: row.spice_level as number,
        basePricePaise: row.base_price_paise as Paise,
        taxRateBps: row.tax_rate_bps as number,
        kitchenStation: row.kitchen_station as KitchenStationType,
        prepTimeMinutes: row.prep_time_minutes as number,
        isAvailable: row.is_available as boolean,
        isFeatured: row.is_featured as boolean,
        variantsCount: Array.isArray(row.menu_variants) ? row.menu_variants.length : 0,
        modifiersCount: Array.isArray(row.menu_item_modifiers) ? row.menu_item_modifiers.length : 0,
      };
    }),
  };
}