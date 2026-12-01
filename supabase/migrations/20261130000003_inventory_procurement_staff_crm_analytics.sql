-- ============================================================================
-- MIGRATION 003: Inventory Ledger, Recipes, Procurement, Staff, CRM, Delivery, AI
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 8. INVENTORY & RECIPES (IMMUTABLE STOCK LEDGER)
-- ----------------------------------------------------------------------------
CREATE TABLE public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  base_unit TEXT NOT NULL CHECK (base_unit IN ('g', 'ml', 'pcs')),
  purchase_unit TEXT NOT NULL DEFAULT 'kg',
  unit_conversion_factor NUMERIC(12, 4) NOT NULL DEFAULT 1000 CHECK (unit_conversion_factor > 0),
  reorder_level_base_qty NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (reorder_level_base_qty >= 0),
  weighted_avg_cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (weighted_avg_cost_paise >= 0),
  is_perishable BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, sku),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_inv_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  movement_type public.stock_movement_type NOT NULL,
  quantity_delta_base NUMERIC(14, 3) NOT NULL CHECK (quantity_delta_base <> 0),
  unit_cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_paise >= 0),
  batch_code TEXT,
  expires_at DATE,
  reference_type TEXT,
  reference_id UUID,
  notes TEXT,
  created_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, branch_id, idempotency_key),
  CONSTRAINT fk_sm_item FOREIGN KEY (tenant_id, branch_id, inventory_item_id)
    REFERENCES public.inventory_items(tenant_id, branch_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_stock_movements_item ON public.stock_movements(branch_id, inventory_item_id, created_at DESC);

CREATE TABLE public.recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL,
  variant_id UUID,
  yield_portions NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (yield_portions > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id),
  UNIQUE NULLS NOT DISTINCT (menu_item_id, variant_id),
  CONSTRAINT fk_recipe_menu_item FOREIGN KEY (tenant_id, menu_item_id)
    REFERENCES public.menu_items(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.recipe_ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  recipe_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  quantity_base_required NUMERIC(14, 3) NOT NULL CHECK (quantity_base_required > 0),
  wastage_factor_bps INTEGER NOT NULL DEFAULT 0 CHECK (wastage_factor_bps BETWEEN 0 AND 5000),
  CONSTRAINT fk_ri_recipe FOREIGN KEY (tenant_id, recipe_id)
    REFERENCES public.recipes(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_ri_inv_item FOREIGN KEY (tenant_id, branch_id, inventory_item_id)
    REFERENCES public.inventory_items(tenant_id, branch_id, id) ON DELETE RESTRICT
);

-- ----------------------------------------------------------------------------
-- 9. PROCUREMENT: SUPPLIERS & PURCHASE ORDERS
-- ----------------------------------------------------------------------------
CREATE TABLE public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  gstin TEXT,
  address TEXT,
  payment_terms_days INTEGER NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  po_number TEXT NOT NULL,
  status public.po_status NOT NULL DEFAULT 'draft',
  subtotal_paise BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  expected_delivery_date DATE,
  received_at TIMESTAMPTZ,
  created_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, po_number),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_po_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_supplier FOREIGN KEY (tenant_id, supplier_id)
    REFERENCES public.suppliers(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  purchase_order_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  ordered_purchase_qty NUMERIC(12, 3) NOT NULL CHECK (ordered_purchase_qty > 0),
  received_purchase_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (received_purchase_qty >= 0),
  unit_price_paise BIGINT NOT NULL CHECK (unit_price_paise >= 0),
  tax_rate_bps INTEGER NOT NULL DEFAULT 0,
  line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0),
  CONSTRAINT fk_poi_po FOREIGN KEY (tenant_id, branch_id, purchase_order_id)
    REFERENCES public.purchase_orders(tenant_id, branch_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_item FOREIGN KEY (tenant_id, branch_id, inventory_item_id)
    REFERENCES public.inventory_items(tenant_id, branch_id, id) ON DELETE RESTRICT
);

-- ----------------------------------------------------------------------------
-- 10. STAFF, SHIFTS, ATTENDANCE & ACTIVITY LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE public.staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL UNIQUE REFERENCES public.memberships(id) ON DELETE CASCADE,
  primary_branch_id UUID NOT NULL,
  employee_code TEXT NOT NULL,
  designation TEXT NOT NULL,
  monthly_salary_paise BIGINT NOT NULL DEFAULT 0 CHECK (monthly_salary_paise >= 0),
  joined_on DATE NOT NULL DEFAULT CURRENT_DATE,
  emergency_contact TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, employee_code),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_staff_branch FOREIGN KEY (tenant_id, primary_branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  staff_profile_id UUID NOT NULL,
  shift_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_shifts_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_shifts_staff FOREIGN KEY (tenant_id, staff_profile_id)
    REFERENCES public.staff_profiles(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  staff_profile_id UUID NOT NULL,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  clock_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  clock_out_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'late', 'half_day', 'absent', 'leave')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_profile_id, attendance_date),
  CONSTRAINT fk_att_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_att_staff FOREIGN KEY (tenant_id, staff_profile_id)
    REFERENCES public.staff_profiles(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.staff_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID,
  staff_profile_id UUID,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. CUSTOMERS & LOYALTY
-- ----------------------------------------------------------------------------
CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  birth_date DATE,
  referral_code TEXT NOT NULL,
  referred_by_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  total_orders_count INTEGER NOT NULL DEFAULT 0,
  lifetime_spend_paise BIGINT NOT NULL DEFAULT 0,
  segment TEXT NOT NULL DEFAULT 'new' CHECK (segment IN ('new', 'regular', 'vip', 'at_risk')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, phone),
  UNIQUE (tenant_id, referral_code),
  UNIQUE (tenant_id, id)
);

ALTER TABLE public.orders
  ADD CONSTRAINT fk_orders_customer FOREIGN KEY (tenant_id, customer_id)
  REFERENCES public.customers(tenant_id, id) ON DELETE SET NULL;

CREATE TABLE public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  label TEXT NOT NULL DEFAULT 'Home',
  address_line1 TEXT NOT NULL,
  landmark TEXT,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_ca_customer FOREIGN KEY (tenant_id, customer_id)
    REFERENCES public.customers(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.loyalty_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL UNIQUE,
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  lifetime_points_earned INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points_earned >= 0),
  tier TEXT NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze', 'silver', 'gold', 'platinum')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_la_customer FOREIGN KEY (tenant_id, customer_id)
    REFERENCES public.customers(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.loyalty_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  loyalty_account_id UUID NOT NULL,
  order_id UUID,
  idempotency_key TEXT NOT NULL,
  points_delta INTEGER NOT NULL CHECK (points_delta <> 0),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, idempotency_key),
  CONSTRAINT fk_lt_account FOREIGN KEY (tenant_id, loyalty_account_id)
    REFERENCES public.loyalty_accounts(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.loyalty_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  points_required INTEGER NOT NULL CHECK (points_required > 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (discount_bps BETWEEN 0 AND 10000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 12. DELIVERY MANAGEMENT
-- ----------------------------------------------------------------------------
CREATE TABLE public.delivery_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_id UUID NOT NULL UNIQUE,
  customer_address_id UUID REFERENCES public.customer_addresses(id) ON DELETE SET NULL,
  delivery_address_snapshot JSONB NOT NULL,
  delivery_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_paise >= 0),
  is_cod BOOLEAN NOT NULL DEFAULT FALSE,
  cod_collected_paise BIGINT NOT NULL DEFAULT 0 CHECK (cod_collected_paise >= 0),
  status public.delivery_status NOT NULL DEFAULT 'pending_assignment',
  estimated_delivery_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_do_order FOREIGN KEY (tenant_id, branch_id, order_id)
    REFERENCES public.orders(tenant_id, branch_id, id) ON DELETE CASCADE
);

CREATE TABLE public.delivery_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  delivery_order_id UUID NOT NULL,
  rider_staff_id UUID,
  external_partner_name TEXT,
  rider_phone TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT fk_da_delivery FOREIGN KEY (tenant_id, branch_id, delivery_order_id)
    REFERENCES public.delivery_orders(tenant_id, branch_id, id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 13. ANALYTICS, AUDIT LOGS, AI INSIGHTS & NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE public.daily_sales_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  summary_date DATE NOT NULL,
  total_orders INTEGER NOT NULL DEFAULT 0,
  gross_sales_paise BIGINT NOT NULL DEFAULT 0,
  discounts_paise BIGINT NOT NULL DEFAULT 0,
  taxes_paise BIGINT NOT NULL DEFAULT 0,
  net_sales_paise BIGINT NOT NULL DEFAULT 0,
  cash_sales_paise BIGINT NOT NULL DEFAULT 0,
  digital_sales_paise BIGINT NOT NULL DEFAULT 0,
  refunds_paise BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, summary_date),
  CONSTRAINT fk_dss_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address INET,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_tenant_created ON public.audit_logs(tenant_id, created_at DESC);

CREATE TABLE public.ai_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('sales', 'inventory', 'waste', 'menu_engineering', 'peak_hours')),
  title TEXT NOT NULL,
  recommendation_summary TEXT NOT NULL,
  supporting_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_score NUMERIC(4, 3) NOT NULL CHECK (confidence_score BETWEEN 0 AND 1),
  is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_ai_insights_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.ai_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  forecast_date DATE NOT NULL,
  predicted_orders INTEGER NOT NULL,
  predicted_revenue_paise BIGINT NOT NULL,
  peak_hour_start INTEGER CHECK (peak_hour_start BETWEEN 0 AND 23),
  peak_hour_end INTEGER CHECK (peak_hour_end BETWEEN 0 AND 23),
  item_demand_predictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, forecast_date),
  CONSTRAINT fk_ai_forecasts_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID,
  recipient_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  enable_sound_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  enable_push_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  muted_types TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- RLS ENABLEMENT & POLICIES FOR ALL REMAINING TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_sales_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- Branch-isolated policies
CREATE POLICY "inventory_items_branch" ON public.inventory_items FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "stock_movements_branch" ON public.stock_movements FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "recipes_tenant" ON public.recipes FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "recipe_ingredients_branch" ON public.recipe_ingredients FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "suppliers_tenant" ON public.suppliers FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "purchase_orders_branch" ON public.purchase_orders FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "purchase_order_items_branch" ON public.purchase_order_items FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "staff_profiles_tenant" ON public.staff_profiles FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "shifts_branch" ON public.shifts FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "attendance_branch" ON public.attendance FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "staff_activity_logs_tenant" ON public.staff_activity_logs FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));

CREATE POLICY "customers_tenant" ON public.customers FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "customer_addresses_tenant" ON public.customer_addresses FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "loyalty_accounts_tenant" ON public.loyalty_accounts FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "loyalty_transactions_tenant" ON public.loyalty_transactions FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "loyalty_rewards_tenant" ON public.loyalty_rewards FOR ALL TO authenticated
  USING (public.has_tenant_access(tenant_id)) WITH CHECK (public.has_tenant_access(tenant_id));

CREATE POLICY "delivery_orders_branch" ON public.delivery_orders FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "delivery_assignments_branch" ON public.delivery_assignments FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "daily_sales_summaries_branch" ON public.daily_sales_summaries FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "audit_logs_tenant_select" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_platform_admin() OR (tenant_id IS NOT NULL AND public.has_permission(tenant_id, 'audit:read')));
CREATE POLICY "ai_insights_branch" ON public.ai_insights FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "ai_forecasts_branch" ON public.ai_forecasts FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id)) WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "notifications_recipient" ON public.notifications FOR ALL TO authenticated
  USING (recipient_user_id = auth.uid() OR (recipient_user_id IS NULL AND public.has_tenant_access(tenant_id)))
  WITH CHECK (public.has_tenant_access(tenant_id));
CREATE POLICY "notification_preferences_self" ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Updated-at triggers
CREATE TRIGGER trg_inv_items_updated_at BEFORE UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_recipes_updated_at BEFORE UPDATE ON public.recipes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_po_updated_at BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_staff_updated_at BEFORE UPDATE ON public.staff_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_delivery_updated_at BEFORE UPDATE ON public.delivery_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();