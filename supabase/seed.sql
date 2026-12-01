-- ============================================================================
-- LOCAL DEVELOPMENT SEED DATA (Executed automatically on `supabase db reset`)
-- ============================================================================

DO $$
DECLARE
  v_tenant_id UUID := '10000000-0000-0000-0000-000000000001';
  v_branch_id UUID := '20000000-0000-0000-0000-000000000001';
  v_plan_id UUID;
  v_cat_tandoor UUID := '30000000-0000-0000-0000-000000000001';
  v_cat_mains UUID := '30000000-0000-0000-0000-000000000002';
  v_cat_chinese UUID := '30000000-0000-0000-0000-000000000003';
  v_cat_beverages UUID := '30000000-0000-0000-0000-000000000004';
  v_cat_desserts UUID := '30000000-0000-0000-0000-000000000005';
  v_item_paneer_tikka UUID := '40000000-0000-0000-0000-000000000001';
  v_item_butter_chicken UUID := '40000000-0000-0000-0000-000000000002';
  v_item_hakka_noodles UUID := '40000000-0000-0000-0000-000000000003';
  v_item_masala_chai UUID := '40000000-0000-0000-0000-000000000004';
  v_item_rasmalai UUID := '40000000-0000-0000-0000-000000000005';
  v_ing_paneer UUID := '50000000-0000-0000-0000-000000000001';
  v_ing_chicken UUID := '50000000-0000-0000-0000-000000000002';
  v_recipe_paneer UUID := '60000000-0000-0000-0000-000000000001';
  v_supplier_id UUID := '70000000-0000-0000-0000-000000000001';
  v_table_1 UUID := '80000000-0000-0000-0000-000000000001';
  v_table_2 UUID := '80000000-0000-0000-0000-000000000002';
BEGIN
  SELECT id INTO v_plan_id FROM public.plans WHERE code = 'growth' LIMIT 1;

  INSERT INTO public.tenants (
    id, slug, name, legal_business_name, gstin, fssai_license, owner_email, status
  )
  VALUES (
    v_tenant_id,
    'luxe-dine',
    'Luxe Dine Hospitality',
    'Luxe Dine Fine Dining Pvt Ltd',
    '19AABCU9603R1ZM',
    '12824001000452',
    'owner@luxedine.in',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions (tenant_id, plan_id, status, billing_interval)
    VALUES (v_tenant_id, v_plan_id, 'active', 'monthly')
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  INSERT INTO public.branches (
    id, tenant_id, code, name, address_line1, city, state, postal_code, phone
  )
  VALUES (
    v_branch_id,
    v_tenant_id,
    'KOL-PARK',
    'Park Street Flagship',
    '24 Park Street, Heritage Wing',
    'Kolkata',
    'West Bengal',
    '700016',
    '+91 98300 11223'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.restaurant_settings (
    tenant_id, branch_id, service_charge_bps, cgst_bps, sgst_bps
  )
  VALUES (v_tenant_id, v_branch_id, 500, 250, 250)
  ON CONFLICT (branch_id) DO NOTHING;

  -- 5 Default Kitchen Stations
  INSERT INTO public.kitchen_stations (tenant_id, branch_id, station_type, display_name)
  VALUES
    (v_tenant_id, v_branch_id, 'hot_kitchen', 'Hot Kitchen'),
    (v_tenant_id, v_branch_id, 'chinese', 'Wok & Chinese'),
    (v_tenant_id, v_branch_id, 'tandoor', 'Tandoor & Grill'),
    (v_tenant_id, v_branch_id, 'beverage', 'Beverage & Barista'),
    (v_tenant_id, v_branch_id, 'dessert', 'Patisserie & Dessert')
  ON CONFLICT (branch_id, station_type) DO NOTHING;

  -- Dining Tables
  INSERT INTO public.restaurant_tables (id, tenant_id, branch_id, floor_zone, table_number, capacity, shape)
  VALUES
    (v_table_1, v_tenant_id, v_branch_id, 'Main Dining', 'T-01', 4, 'rectangle'),
    (v_table_2, v_tenant_id, v_branch_id, 'Main Dining', 'T-02', 2, 'circle')
  ON CONFLICT (id) DO NOTHING;

  -- Trilingual Menu Categories (English, Bengali, Hindi)
  INSERT INTO public.menu_categories (id, tenant_id, name_en, name_bn, name_hi, sort_order)
  VALUES
    (v_cat_tandoor, v_tenant_id, 'Tandoor Starters', 'তন্দুর স্টার্টার', 'तंदूर स्टार्टर्स', 1),
    (v_cat_mains, v_tenant_id, 'Royal Mains', 'শাহী মেইন কোর্স', 'शाही मुख्य व्यंजन', 2),
    (v_cat_chinese, v_tenant_id, 'Oriental Wok', 'চাইনিজ ওয়ক', 'चाइनीज वोक', 3),
    (v_cat_beverages, v_tenant_id, 'Artisanal Beverages', 'পানীয়', 'पेय पदार्थ', 4),
    (v_cat_desserts, v_tenant_id, 'Indian Desserts', 'মিষ্টান্ন', 'मिठाइयाँ', 5)
  ON CONFLICT (id) DO NOTHING;

  -- Trilingual Menu Items
  INSERT INTO public.menu_items (
    id, tenant_id, category_id, name_en, name_bn, name_hi,
    description_en, dietary_type, base_price_paise, tax_rate_bps, kitchen_station, is_featured
  )
  VALUES
    (
      v_item_paneer_tikka, v_tenant_id, v_cat_tandoor,
      'Charcoal Paneer Tikka', 'চারকোল পনির টিক্কা', 'चारकोल पनीर टिक्का',
      'Cottage cheese marinated in hung curd, saffron, and roasted gram flour.',
      'veg', 38500, 500, 'tandoor', TRUE
    ),
    (
      v_item_butter_chicken, v_tenant_id, v_cat_mains,
      'Old Delhi Butter Chicken', 'ওল্ড দিল্লি বাটার চিকেন', 'पुरानी दिल्ली बटर चिकन',
      'Tandoor-smoked chicken simmered in velvety San Marzano tomato & fenugreek gravy.',
      'non_veg', 49500, 500, 'hot_kitchen', TRUE
    ),
    (
      v_item_hakka_noodles, v_tenant_id, v_cat_chinese,
      'Burnt Garlic Hakka Noodles', 'বার্ন্ট গার্লিক হাক্কা নুডলস', 'बर्न्ट गार्लिक हक्का नूडल्स',
      'Wok-tossed hand-pulled noodles with crispy garlic, scallions, and bell peppers.',
      'veg', 29500, 500, 'chinese', FALSE
    ),
    (
      v_item_masala_chai, v_tenant_id, v_cat_beverages,
      'Cardamom Kulhad Chai', 'এলাচ কুলহাড় চা', 'इलायची कुल्हड़ चाय',
      'Assam orthodox tea brewed with green cardamom and ginger.',
      'veg', 11000, 500, 'beverage', FALSE
    ),
    (
      v_item_rasmalai, v_tenant_id, v_cat_desserts,
      'Saffron Pistachio Rasmalai', 'জাফরান পেস্তা রসমালাই', 'केसर पिस्ता रसमलाई',
      'Poached cottage cheese medallions soaked in reduced saffron milk.',
      'veg', 21000, 500, 'dessert', TRUE
    )
  ON CONFLICT (id) DO NOTHING;

  -- Inventory Raw Materials & Initial Opening Stock
  INSERT INTO public.inventory_items (
    id, tenant_id, branch_id, sku, name, category, base_unit, purchase_unit,
    unit_conversion_factor, reorder_level_base_qty, weighted_avg_cost_paise, is_perishable
  )
  VALUES
    (v_ing_paneer, v_tenant_id, v_branch_id, 'ING-PAN-01', 'Fresh Malai Paneer', 'Dairy', 'g', 'kg', 1000, 2000, 42, TRUE),
    (v_ing_chicken, v_tenant_id, v_branch_id, 'ING-CHK-01', 'Boneless Chicken Tikka Cut', 'Poultry', 'g', 'kg', 1000, 3000, 34, TRUE)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.stock_movements (
    tenant_id, branch_id, inventory_item_id, idempotency_key, movement_type,
    quantity_delta_base, unit_cost_paise, batch_code, notes
  )
  VALUES
    (v_tenant_id, v_branch_id, v_ing_paneer, 'seed-open-paneer', 'purchase_receipt', 10000, 42, 'SEED-01', 'Opening seed stock'),
    (v_tenant_id, v_branch_id, v_ing_chicken, 'seed-open-chicken', 'purchase_receipt', 15000, 34, 'SEED-02', 'Opening seed stock')
  ON CONFLICT (tenant_id, branch_id, idempotency_key) DO NOTHING;

  -- Recipe Link: Charcoal Paneer Tikka consumes 220g Paneer + 5% prep trim
  INSERT INTO public.recipes (id, tenant_id, menu_item_id, yield_portions)
  VALUES (v_recipe_paneer, v_tenant_id, v_item_paneer_tikka, 1)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.recipe_ingredients (
    tenant_id, branch_id, recipe_id, inventory_item_id, quantity_base_required, wastage_factor_bps
  )
  VALUES (v_tenant_id, v_branch_id, v_recipe_paneer, v_ing_paneer, 220, 500)
  ON CONFLICT DO NOTHING;

  -- Supplier, Loyalty Reward & Promo Coupon
  INSERT INTO public.suppliers (id, tenant_id, name, contact_person, phone)
  VALUES (v_supplier_id, v_tenant_id, 'Bengal Fresh Farms & Dairy', 'Subhash Ghosh', '+91 98311 44556')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.loyalty_rewards (tenant_id, name, points_required, discount_paise)
  VALUES (v_tenant_id, 'Complimentary Saffron Rasmalai', 200, 21000)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.coupons (tenant_id, code, description, discount_paise, min_order_paise)
  VALUES (v_tenant_id, 'LUXE150', 'Flat ₹150 off on orders above ₹999', 15000, 99900)
  ON CONFLICT (tenant_id, code) DO NOTHING;
END $$;