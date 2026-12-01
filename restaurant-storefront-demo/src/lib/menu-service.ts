import { MENU_CATEGORIES, MENU_ITEMS, type MenuItem } from '@/data/menu';

interface DbCategoryRow {
  id: string;
  name_en: string;
  sort_order?: number | null;
}

interface DbMenuItemRow {
  id: string;
  category_id: string;
  name_en: string;
  description_en?: string | null;
  base_price_paise?: number | null;
  dietary_type?: string | null;
  image_url?: string | null;
  is_featured?: boolean | null;
  is_available?: boolean | null;
  prep_time_minutes?: number | null;
}

function getFallbackDishImage(categoryName: string): string {
  const lower = categoryName.toLowerCase();
  if (lower.includes('biryani') || lower.includes('rice')) {
    return '/images/dishes/chicken-biryani.svg';
  }
  if (lower.includes('pasta') || lower.includes('noodle')) {
    return '/images/dishes/alfredo-pasta.svg';
  }
  if (lower.includes('dessert') || lower.includes('sweet')) {
    return '/images/dishes/lava-cake.svg';
  }
  if (lower.includes('starter') || lower.includes('tandoor') || lower.includes('kebab')) {
    return '/images/dishes/paneer-tikka.svg';
  }
  if (lower.includes('beverage') || lower.includes('drink') || lower.includes('mocktail')) {
    return '/images/dishes/mango-cooler.svg';
  }
  return '/images/dishes/grilled-steak.svg';
}

export async function getStorefrontMenu(): Promise<{
  categories: string[];
  items: MenuItem[];
}> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return {
      categories: MENU_CATEGORIES,
      items: MENU_ITEMS,
    };
  }

  try {
    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      'Content-Type': 'application/json',
    };

    const [catRes, itemRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/menu_categories?select=id,name_en,sort_order&is_active=eq.true&order=sort_order.asc`,
        { headers, cache: 'no-store' }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/menu_items?select=id,category_id,name_en,description_en,base_price_paise,dietary_type,image_url,is_featured,is_available,prep_time_minutes,sort_order&is_available=eq.true&order=sort_order.asc`,
        { headers, cache: 'no-store' }
      ),
    ]);

    if (!catRes.ok || !itemRes.ok) {
      return { categories: MENU_CATEGORIES, items: MENU_ITEMS };
    }

    const rawCategories = (await catRes.json()) as DbCategoryRow[];
    const rawItems = (await itemRes.json()) as DbMenuItemRow[];

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return { categories: MENU_CATEGORIES, items: MENU_ITEMS };
    }

    const categoryNameById = new Map<string, string>();
    const categoryNames: string[] = ['All'];

    for (const cat of rawCategories) {
      if (cat.id && cat.name_en) {
        categoryNameById.set(cat.id, cat.name_en);
        if (!categoryNames.includes(cat.name_en)) {
          categoryNames.push(cat.name_en);
        }
      }
    }

    const mappedItems: MenuItem[] = rawItems.map((row, idx) => {
      const categoryName = categoryNameById.get(row.category_id) ?? 'Specials';
      if (!categoryNames.includes(categoryName)) {
        categoryNames.push(categoryName);
      }

      const isVeg = row.dietary_type === 'veg' || row.dietary_type === 'vegan';
      const priceRupees = Math.max(0, Math.round(Number(row.base_price_paise ?? 0) / 100));
      const trimmedImage = row.image_url?.trim();

      return {
        id: row.id,
        name: row.name_en,
        category: categoryName,
        description:
          row.description_en?.trim() ||
          'Prepared fresh to order with aromatic spices and handpicked ingredients.',
        demoPrice: priceRupees,
        sampleRating: idx % 2 === 0 ? '4.9' : '4.8',
        dietary: isVeg ? 'Veg' : 'Non-Veg',
        prepMinutes: Number(row.prep_time_minutes ?? 15),
        image: trimmedImage && trimmedImage.length > 0 ? trimmedImage : getFallbackDishImage(categoryName),
        isSignature: Boolean(row.is_featured),
      };
    });

    return {
      categories: categoryNames,
      items: mappedItems,
    };
  } catch {
    return {
      categories: MENU_CATEGORIES,
      items: MENU_ITEMS,
    };
  }
}