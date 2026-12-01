import { createClient } from '@supabase/supabase-js';
import {
  RestaurantWebsiteClient,
  type PublicMenuCategory,
  type PublicMenuDish,
  type PublicRestaurantProfile,
  type PublicTableInfo,
} from './RestaurantWebsiteClient';

export const dynamic = 'force-dynamic';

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
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const [
        { data: tenant },
        { data: branch },
        { data: rawCategories },
        { data: rawDishes },
        { data: rawTables },
      ] = await Promise.all([
        supabase
          .from('tenants')
          .select('id, name, owner_email')
          .eq('status', 'active')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('branches')
          .select('id, name, address_line1, city, state, phone')
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('menu_categories')
          .select('id, name_en, name_bn, name_hi')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('menu_items')
          .select(
            'id, category_id, name_en, name_bn, description_en, base_price_paise, dietary_type, image_url, is_featured, is_available, prep_time_minutes'
          )
          .eq('is_available', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('restaurant_tables')
          .select('id, table_number, floor_zone, capacity, status')
          .eq('is_active', true)
          .order('table_number', { ascending: true }),
      ]);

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

      if (rawCategories) {
        categories = rawCategories.map((c) => ({
          id: c.id as string,
          nameEn: c.name_en as string,
          nameBn: (c.name_bn as string | null) ?? null,
        }));
      }

      const categoryMap = new Map(categories.map((c) => [c.id, c.nameEn]));

      if (rawDishes) {
        dishes = rawDishes.map((item, idx) => ({
          id: item.id as string,
          categoryId: item.category_id as string,
          categoryName: categoryMap.get(item.category_id as string) ?? 'Chef Specials',
          nameEn: item.name_en as string,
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
      }

      if (rawTables) {
        tables = rawTables.map((t) => ({
          id: t.id as string,
          tableNumber: t.table_number as string,
          floorZone: (t.floor_zone as string) ?? 'Main Dining',
          capacity: Number(t.capacity ?? 4),
          status: (t.status as string) ?? 'available',
        }));
      }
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