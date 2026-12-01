import type { SupabaseClient } from '@supabase/supabase-js';
import { hashQrToken, verifyTableQrToken } from '@restaurant-os/business-logic';
import type {
  DietaryType,
  KitchenStationType,
  OrderStatus,
  Paise,
  PaymentStatus,
  SupportedLocale,
  UUID,
} from '@restaurant-os/types';

export interface CustomerMenuVariant {
  id: UUID;
  nameEn: string;
  nameBn: string | null;
  nameHi: string | null;
  pricePaise: Paise;
  isDefault: boolean;
}

export interface CustomerModifierGroup {
  id: UUID;
  nameEn: string;
  nameBn: string | null;
  nameHi: string | null;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: Array<{
    id: UUID;
    nameEn: string;
    nameBn: string | null;
    nameHi: string | null;
    priceDeltaPaise: Paise;
  }>;
}

export interface CustomerMenuItem {
  id: UUID;
  categoryId: UUID;
  nameEn: string;
  nameBn: string | null;
  nameHi: string | null;
  descriptionEn: string | null;
  descriptionBn: string | null;
  descriptionHi: string | null;
  imageUrl: string | null;
  dietaryType: DietaryType;
  spiceLevel: number;
  basePricePaise: Paise;
  taxRateBps: number;
  kitchenStation: KitchenStationType;
  prepTimeMinutes: number;
  isAvailable: boolean;
  isFeatured: boolean;
  variants: CustomerMenuVariant[];
  modifierGroups: CustomerModifierGroup[];
}

export interface ActiveSessionOrderSummary {
  id: UUID;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalPaise: Paise;
  placedAt: string;
  items: Array<{
    id: UUID;
    itemNameSnapshot: string;
    variantNameSnapshot: string | null;
    quantity: number;
    lineTotalPaise: Paise;
    itemStatus: OrderStatus;
  }>;
}

export interface CustomerQrExperienceData {
  tenant: {
    id: UUID;
    name: string;
    logoUrl: string | null;
  };
  branch: {
    id: UUID;
    name: string;
    city: string;
  };
  table: {
    id: UUID;
    tableNumber: string;
    floorZone: string;
  };
  settings: {
    allowCashOnQr: boolean;
    allowOnlineQrPayment: boolean;
    serviceChargeBps: number;
    supportedLocales: SupportedLocale[];
  };
  activeSessionId: UUID | null;
  sessionOrders: ActiveSessionOrderSummary[];
  categories: Array<{
    id: UUID;
    nameEn: string;
    nameBn: string | null;
    nameHi: string | null;
  }>;
  items: CustomerMenuItem[];
}

export async function resolveCustomerQrExperience(
  serviceSupabase: SupabaseClient,
  rawQrToken: string
): Promise<CustomerQrExperienceData | null> {
  const verified = verifyTableQrToken(rawQrToken);
  if (!verified) {
    return null;
  }

  const tokenHash = hashQrToken(rawQrToken);

  const { data: qrRow, error: qrErr } = await serviceSupabase
    .from("table_qr_codes")
    .select("id, tenant_id, branch_id, table_id, is_active")
    .eq("token_hash", tokenHash)
    .eq("is_active", true)
    .maybeSingle();

  if (qrErr || !qrRow) {
    return null;
  }

  const [{ data: tenant }, { data: branch }, { data: table }] = await Promise.all([
    serviceSupabase
      .from("tenants")
      .select("id, name, logo_url, status")
      .eq("id", qrRow.tenant_id)
      .maybeSingle(),
    serviceSupabase
      .from("branches")
      .select("id, name, city, is_active")
      .eq("id", qrRow.branch_id)
      .maybeSingle(),
    serviceSupabase
      .from("restaurant_tables")
      .select("id, table_number, floor_zone, is_active")
      .eq("id", qrRow.table_id)
      .maybeSingle(),
  ]);

  if (
    !tenant ||
    !branch ||
    !table ||
    !branch.is_active ||
    !table.is_active ||
    !["trial", "active", "past_due"].includes(tenant.status)
  ) {
    return null;
  }

  const [
    { data: settings },
    { data: activeSession },
    { data: categories },
    { data: rawItems },
  ] = await Promise.all([
    serviceSupabase
      .from('restaurant_settings')
      .select('allow_cash_on_qr, allow_online_qr_payment, service_charge_bps, supported_locales')
      .eq('tenant_id', tenant.id)
      .eq('branch_id', branch.id)
      .single(),
    serviceSupabase
      .from('table_sessions')
      .select('id')
      .eq('tenant_id', tenant.id)
      .eq('branch_id', branch.id)
      .eq('table_id', table.id)
      .in('status', ['open', 'bill_requested'])
      .order('opened_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    serviceSupabase
      .from('menu_categories')
      .select('id, name_en, name_bn, name_hi')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    serviceSupabase
      .from('menu_items')
      .select(
        `
        id,
        category_id,
        name_en,
        name_bn,
        name_hi,
        description_en,
        description_bn,
        description_hi,
        image_url,
        dietary_type,
        spice_level,
        base_price_paise,
        tax_rate_bps,
        kitchen_station,
        prep_time_minutes,
        is_available,
        is_featured,
        menu_variants(id, name_en, name_bn, name_hi, price_paise, is_default, is_available, sort_order),
        menu_item_modifiers(
          sort_order,
          modifiers!inner(
            id,
            name_en,
            name_bn,
            name_hi,
            is_required,
            min_selections,
            max_selections,
            modifier_options(id, name_en, name_bn, name_hi, price_delta_paise, is_available, sort_order)
          )
        )
      `
      )
      .eq('tenant_id', tenant.id)
      .order('sort_order', { ascending: true }),
  ]);

  let sessionOrders: ActiveSessionOrderSummary[] = [];
  if (activeSession?.id) {
    const { data: ordersData } = await serviceSupabase
      .from('orders')
      .select(
        `
        id,
        order_number,
        status,
        payment_status,
        total_paise,
        placed_at,
        order_items(id, item_name_snapshot, variant_name_snapshot, quantity, line_total_paise, item_status)
      `
      )
      .eq('table_session_id', activeSession.id)
      .order('placed_at', { ascending: false });

    sessionOrders = (ordersData ?? []).map((o) => ({
      id: o.id as UUID,
      orderNumber: o.order_number as string,
      status: o.status as OrderStatus,
      paymentStatus: o.payment_status as PaymentStatus,
      totalPaise: o.total_paise as Paise,
      placedAt: o.placed_at as string,
      items: Array.isArray(o.order_items)
        ? o.order_items.map((oi: Record<string, unknown>) => ({
            id: oi.id as UUID,
            itemNameSnapshot: oi.item_name_snapshot as string,
            variantNameSnapshot: (oi.variant_name_snapshot as string | null) ?? null,
            quantity: oi.quantity as number,
            lineTotalPaise: oi.line_total_paise as Paise,
            itemStatus: oi.item_status as OrderStatus,
          }))
        : [],
    }));
  }

  const items: CustomerMenuItem[] = (rawItems ?? []).map((row) => {
    const rawVariants = Array.isArray(row.menu_variants) ? row.menu_variants : [];
    const variants: CustomerMenuVariant[] = rawVariants
      .filter((v: Record<string, unknown>) => v.is_available === true)
      .map((v: Record<string, unknown>) => ({
        id: v.id as UUID,
        nameEn: v.name_en as string,
        nameBn: (v.name_bn as string | null) ?? null,
        nameHi: (v.name_hi as string | null) ?? null,
        pricePaise: v.price_paise as Paise,
        isDefault: Boolean(v.is_default),
      }));

    const rawModLinks = Array.isArray(row.menu_item_modifiers) ? row.menu_item_modifiers : [];
    const modifierGroups: CustomerModifierGroup[] = rawModLinks.map((link: Record<string, unknown>) => {
      const mod = link.modifiers as Record<string, unknown>;
      const rawOpts = Array.isArray(mod.modifier_options) ? mod.modifier_options : [];
      return {
        id: mod.id as UUID,
        nameEn: mod.name_en as string,
        nameBn: (mod.name_bn as string | null) ?? null,
        nameHi: (mod.name_hi as string | null) ?? null,
        isRequired: Boolean(mod.is_required),
        minSelections: Number(mod.min_selections ?? 0),
        maxSelections: Number(mod.max_selections ?? 5),
        options: rawOpts
          .filter((o: Record<string, unknown>) => o.is_available === true)
          .map((o: Record<string, unknown>) => ({
            id: o.id as UUID,
            nameEn: o.name_en as string,
            nameBn: (o.name_bn as string | null) ?? null,
            nameHi: (o.name_hi as string | null) ?? null,
            priceDeltaPaise: o.price_delta_paise as Paise,
          })),
      };
    });

    return {
      id: row.id as UUID,
      categoryId: row.category_id as UUID,
      nameEn: row.name_en as string,
      nameBn: (row.name_bn as string | null) ?? null,
      nameHi: (row.name_hi as string | null) ?? null,
      descriptionEn: (row.description_en as string | null) ?? null,
      descriptionBn: (row.description_bn as string | null) ?? null,
      descriptionHi: (row.description_hi as string | null) ?? null,
      imageUrl: (row.image_url as string | null) ?? null,
      dietaryType: row.dietary_type as DietaryType,
      spiceLevel: Number(row.spice_level ?? 1),
      basePricePaise: row.base_price_paise as Paise,
      taxRateBps: Number(row.tax_rate_bps ?? 500),
      kitchenStation: row.kitchen_station as KitchenStationType,
      prepTimeMinutes: Number(row.prep_time_minutes ?? 15),
      isAvailable: Boolean(row.is_available),
      isFeatured: Boolean(row.is_featured),
      variants,
      modifierGroups,
    };
  });

  return {
    tenant: {
      id: tenant.id,
      name: tenant.name,
      logoUrl: tenant.logo_url,
    },
    branch: {
      id: branch.id,
      name: branch.name,
      city: branch.city,
    },
    table: {
      id: table.id,
      tableNumber: table.table_number,
      floorZone: table.floor_zone,
    },
    settings: {
      allowCashOnQr: settings?.allow_cash_on_qr ?? true,
      allowOnlineQrPayment: settings?.allow_online_qr_payment ?? true,
      serviceChargeBps: settings?.service_charge_bps ?? 0,
      supportedLocales: (settings?.supported_locales as SupportedLocale[] | undefined) ?? [
        'en',
        'bn',
        'hi',
      ],
    },
    activeSessionId: (activeSession?.id as UUID | undefined) ?? null,
    sessionOrders,
    categories: (categories ?? []).map((c) => ({
      id: c.id as UUID,
      nameEn: c.name_en as string,
      nameBn: (c.name_bn as string | null) ?? null,
      nameHi: (c.name_hi as string | null) ?? null,
    })),
    items,
  };
}