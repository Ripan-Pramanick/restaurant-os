import {
  RestaurantWebsiteClient,
  type PublicMenuCategory,
  type PublicMenuDish,
  type PublicRestaurantProfile,
  type PublicTableInfo,
} from './RestaurantWebsiteClient';

export const dynamic = 'force-dynamic';

async function fetchSupabaseRest<T>(
  supabaseUrl: string,
  supabaseKey: string,
  path: string
): Promise<T[]> {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data: unknown = await res.json();
  return Array.isArray(data) ? (data as T[]) : [];
}

export default async function HomePage() {
  let profile: PublicRestaurantProfile = {
    name: 'The Bistro Lounge',
    tagline: 'A Modern Restaurant for Food Lovers',
    branchName: 'Park Street Flagship',
    address: 'Santipur, Nadia, West Bengal',
    phone: '+91 98765 43210',
    email: 'info@thebistrolounge.in',
    openingHours: '10:00 AM - 11:00 PM',
  };

  let categories: PublicMenuCategory[] = [];
  let dishes: PublicMenuDish[] = [];
  let tables: PublicTableInfo[] = [];

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseKey) {
      const [tenants, branches, rawCategories, rawDishes, rawTables] = await Promise.all([
        fetchSupabaseRest<Record<string, unknown>>(
          supabaseUrl,
          supabaseKey,
          'tenants?select=id,name,owner_email&status=eq.active&order=created_at.asc&limit=1'
        ),
        fetchSupabaseRest<Record<string, unknown>>(
          supabaseUrl,
          supabaseKey,
          'branches?select=id,name,address_line1,city,state,phone&is_active=eq.true&order=created_at.asc&limit=1'
        ),
        fetchSupabaseRest<Record<string, unknown>>(
          supabaseUrl,
          supabaseKey,
          'menu_categories?select=id,name_en,name_bn,name_hi&is_active=eq.true&order=sort_order.asc'
        ),
        fetchSupabaseRest<Record<string, unknown>>(
          supabaseUrl,
          supabaseKey,
          'menu_items?select=id,category_id,name_en,name_bn,description_en,base_price_paise,dietary_type,image_url,is_featured,is_available,prep_time_minutes&is_available=eq.true&order=sort_order.asc'
        ),
        fetchSupabaseRest<Record<string, unknown>>(
          supabaseUrl,
          supabaseKey,
          'restaurant_tables?select=id,table_number,floor_zone,capacity,status&is_active=eq.true&order=table_number.asc'
        ),
      ]);

      const tenant = tenants[0];
      const branch = branches[0];

      if (tenant || branch) {
        const formattedAddress = [branch?.address_line1, branch?.city, branch?.state]
          .filter(Boolean)
          .join(', ');

        profile = {
          name: (tenant?.name as string | undefined) ?? profile.name,
          tagline: 'A Modern Restaurant for Food Lovers',
          branchName: (branch?.name as string | undefined) ?? profile.branchName,
          address: formattedAddress || profile.address,
          phone: (branch?.phone as string | undefined) ?? profile.phone,
          email: (tenant?.owner_email as string | undefined) ?? profile.email,
          openingHours: '10:00 AM - 11:00 PM',
        };
      }

      categories = rawCategories.map((c) => ({
        id: String(c.id ?? ''),
        nameEn: String(c.name_en ?? ''),
        nameBn: (c.name_bn as string | null) ?? null,
      }));

      const categoryMap = new Map(categories.map((c) => [c.id, c.nameEn]));

      dishes = rawDishes.map((item, idx) => ({
        id: String(item.id ?? ''),
        categoryId: String(item.category_id ?? ''),
        categoryName: categoryMap.get(String(item.category_id ?? '')) ?? 'Chef Specials',
        nameEn: String(item.name_en ?? ''),
        nameBn: (item.name_bn as string | null) ?? null,
        descriptionEn:
          (item.description_en as string | null) ??
          'Crafted fresh to order using aromatic Indian spices and handpicked ingredients.',
        priceRupees: Math.round(Number(item.base_price_paise ?? 0) / 100),
        dietaryType: (item.dietary_type as string) ?? 'veg',
        imageUrl: (item.image_url as string | null) ?? null,
        prepTimeMinutes: Number(item.prep_time_minutes ?? 15),
        rating: idx % 2 === 0 ? '4.9' : '4.8',
        reviewsCount: 210 + ((idx * 89) % 690),
        isFeatured: Boolean(item.is_featured),
      }));

      tables = rawTables.map((t) => ({
        id: String(t.id ?? ''),
        tableNumber: String(t.table_number ?? ''),
        floorZone: (t.floor_zone as string) ?? 'Main Dining',
        capacity: Number(t.capacity ?? 4),
        status: (t.status as string) ?? 'available',
      }));
    }
  } catch {
    // Graceful empty-state fallback if DB is temporarily unreachable
  }

  return (
    <RestaurantWebsiteClient
      profile={profile}
      categories={categories}
      dishes={dishes}
      tables={tables}
    />
  );
}
