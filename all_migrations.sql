-- ============================================================================
-- MIGRATION 001: Extensions, Core Enums, Multi-Tenant SaaS & RBAC Auth
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ----------------------------------------------------------------------------
-- Shared Trigger for updated_at timestamps
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- Domain Enums
-- ----------------------------------------------------------------------------
CREATE TYPE public.tenant_status AS ENUM ('trial', 'active', 'past_due', 'suspended', 'cancelled');
CREATE TYPE public.subscription_status AS ENUM ('trialing', 'active', 'past_due', 'paused', 'cancelled');
CREATE TYPE public.billing_interval AS ENUM ('monthly', 'yearly');
CREATE TYPE public.membership_status AS ENUM ('invited', 'active', 'suspended');
CREATE TYPE public.table_status AS ENUM ('available', 'occupied', 'bill_requested', 'cleaning', 'blocked');
CREATE TYPE public.session_status AS ENUM ('open', 'bill_requested', 'closed');
CREATE TYPE public.dietary_type AS ENUM ('veg', 'non_veg', 'egg', 'vegan');
CREATE TYPE public.order_channel AS ENUM ('qr_table', 'pos_dine_in', 'pos_takeaway', 'delivery');
CREATE TYPE public.order_status AS ENUM (
  'placed',
  'accepted',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled'
);
CREATE TYPE public.payment_status AS ENUM (
  'unpaid',
  'partially_paid',
  'paid',
  'refunded',
  'partially_refunded'
);
CREATE TYPE public.kitchen_station_type AS ENUM (
  'hot_kitchen',
  'chinese',
  'tandoor',
  'beverage',
  'dessert',
  'bakery',
  'bar'
);
CREATE TYPE public.ticket_status AS ENUM ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
CREATE TYPE public.payment_method AS ENUM ('cash', 'upi', 'card', 'razorpay_online', 'loyalty_points', 'split');
CREATE TYPE public.payment_tx_status AS ENUM ('pending', 'captured', 'failed', 'refunded');
CREATE TYPE public.stock_movement_type AS ENUM (
  'purchase_receipt',
  'order_consumption',
  'order_cancellation_restore',
  'wastage',
  'manual_adjustment',
  'branch_transfer_in',
  'branch_transfer_out'
);
CREATE TYPE public.po_status AS ENUM ('draft', 'submitted', 'partially_received', 'received', 'cancelled');
CREATE TYPE public.delivery_status AS ENUM (
  'pending_assignment',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'failed',
  'cancelled'
);

-- ----------------------------------------------------------------------------
-- 1. TENANT & SAAS SUBSCRIPTION TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_monthly_paise BIGINT NOT NULL CHECK (price_monthly_paise >= 0),
  price_yearly_paise BIGINT NOT NULL CHECK (price_yearly_paise >= 0),
  max_branches INTEGER NOT NULL DEFAULT 1 CHECK (max_branches > 0),
  max_tables_per_branch INTEGER NOT NULL DEFAULT 25 CHECK (max_tables_per_branch > 0),
  max_staff_users INTEGER NOT NULL DEFAULT 15 CHECK (max_staff_users > 0),
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name TEXT NOT NULL,
  legal_business_name TEXT,
  gstin TEXT,
  fssai_license TEXT,
  owner_email TEXT NOT NULL,
  owner_phone TEXT,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  logo_url TEXT,
  status public.tenant_status NOT NULL DEFAULT 'trial',
  is_single_tenant_mode BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.plans(id),
  status public.subscription_status NOT NULL DEFAULT 'trialing',
  billing_interval public.billing_interval NOT NULL DEFAULT 'monthly',
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days'),
  trial_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '14 days'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  gateway_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  phone TEXT,
  email TEXT,
  gstin_override TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code),
  UNIQUE (tenant_id, id)
);

CREATE INDEX idx_branches_tenant_id ON public.branches(tenant_id);

-- ----------------------------------------------------------------------------
-- 2. AUTH, PROFILES, ROLES, PERMISSIONS & MEMBERSHIPS
-- ----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  preferred_locale TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'bn', 'hi')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_level TEXT NOT NULL DEFAULT 'super_admin' CHECK (role_level IN ('super_admin', 'support_admin', 'billing_admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  is_system_role BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code),
  UNIQUE (tenant_id, id)
);

CREATE TABLE public.role_permissions (
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id UUID NOT NULL,
  all_branches BOOLEAN NOT NULL DEFAULT FALSE,
  allowed_branch_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  allowed_station_types public.kitchen_station_type[] NOT NULL DEFAULT '{}'::public.kitchen_station_type[],
  pos_pin_hash TEXT,
  status public.membership_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, user_id),
  CONSTRAINT fk_membership_role_tenant FOREIGN KEY (tenant_id, role_id)
    REFERENCES public.roles(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_memberships_user_id ON public.memberships(user_id);
CREATE INDEX idx_memberships_tenant_id ON public.memberships(tenant_id);

-- ----------------------------------------------------------------------------
-- SECURITY DEFINER RLS HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = auth.uid()
      AND pa.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_access(target_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_admin() OR EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.tenants t ON t.id = m.tenant_id
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND t.status IN ('trial', 'active', 'past_due')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_branch_access(target_tenant_id UUID, target_branch_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_admin() OR EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.tenants t ON t.id = m.tenant_id
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND t.status IN ('trial', 'active', 'past_due')
      AND (m.all_branches = TRUE OR target_branch_id = ANY(m.allowed_branch_ids))
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(target_tenant_id UUID, required_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_admin() OR EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.role_permissions rp ON rp.role_id = m.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND p.code = required_permission
  );
$$;

-- ----------------------------------------------------------------------------
-- RLS POLICIES FOR TENANT & AUTH TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

CREATE POLICY "plans_read_authenticated" ON public.plans
  FOR SELECT TO authenticated USING (is_active = TRUE OR public.is_platform_admin());

CREATE POLICY "plans_platform_admin_all" ON public.plans
  FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

CREATE POLICY "tenants_member_select" ON public.tenants
  FOR SELECT TO authenticated USING (public.has_tenant_access(id));

CREATE POLICY "tenants_owner_update" ON public.tenants
  FOR UPDATE TO authenticated
  USING (public.has_permission(id, 'settings:manage'))
  WITH CHECK (public.has_permission(id, 'settings:manage'));

CREATE POLICY "tenants_platform_admin_all" ON public.tenants
  FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

CREATE POLICY "subscriptions_tenant_select" ON public.subscriptions
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));

CREATE POLICY "subscriptions_platform_admin_all" ON public.subscriptions
  FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

CREATE POLICY "branches_select" ON public.branches
  FOR SELECT TO authenticated USING (public.has_branch_access(tenant_id, id));

CREATE POLICY "branches_manage" ON public.branches
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'branches:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'branches:manage'));

CREATE POLICY "profiles_self_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.memberships m1
      JOIN public.memberships m2 ON m1.tenant_id = m2.tenant_id
      WHERE m1.user_id = auth.uid() AND m2.user_id = profiles.id
    )
  );

CREATE POLICY "profiles_self_update" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "platform_admins_select" ON public.platform_admins
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_platform_admin());

CREATE POLICY "permissions_read_all" ON public.permissions
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "roles_tenant_select" ON public.roles
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));

CREATE POLICY "roles_tenant_manage" ON public.roles
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'roles:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'roles:manage'));

CREATE POLICY "role_permissions_select" ON public.role_permissions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.roles r WHERE r.id = role_permissions.role_id AND public.has_tenant_access(r.tenant_id)
  ));

CREATE POLICY "memberships_select" ON public.memberships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_tenant_access(tenant_id));

CREATE POLICY "memberships_manage" ON public.memberships
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'staff:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'staff:manage'));

-- Triggers
CREATE TRIGGER trg_plans_updated_at BEFORE UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tenants_updated_at BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_branches_updated_at BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_roles_updated_at BEFORE UPDATE ON public.roles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_memberships_updated_at BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();-- ============================================================================
-- MIGRATION 002: Restaurant Floor Plan, QR Codes, Menu, Orders, KDS & Billing
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3. RESTAURANT SETTINGS, TABLES, SESSIONS & QR CODES
-- ----------------------------------------------------------------------------
CREATE TABLE public.restaurant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL UNIQUE,
  allow_cash_on_qr BOOLEAN NOT NULL DEFAULT TRUE,
  allow_online_qr_payment BOOLEAN NOT NULL DEFAULT TRUE,
  auto_accept_qr_orders BOOLEAN NOT NULL DEFAULT FALSE,
  service_charge_bps INTEGER NOT NULL DEFAULT 0 CHECK (service_charge_bps BETWEEN 0 AND 3000),
  cgst_bps INTEGER NOT NULL DEFAULT 250 CHECK (cgst_bps BETWEEN 0 AND 2800),
  sgst_bps INTEGER NOT NULL DEFAULT 250 CHECK (sgst_bps BETWEEN 0 AND 2800),
  packaging_charge_paise BIGINT NOT NULL DEFAULT 0 CHECK (packaging_charge_paise >= 0),
  default_delivery_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (default_delivery_fee_paise >= 0),
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  invoice_footer_note TEXT,
  supported_locales TEXT[] NOT NULL DEFAULT ARRAY['en', 'bn', 'hi'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_settings_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.restaurant_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  floor_zone TEXT NOT NULL DEFAULT 'Main Dining',
  table_number TEXT NOT NULL,
  display_name TEXT,
  capacity INTEGER NOT NULL DEFAULT 4 CHECK (capacity > 0),
  shape TEXT NOT NULL DEFAULT 'rectangle' CHECK (shape IN ('circle', 'rectangle', 'square')),
  pos_x INTEGER NOT NULL DEFAULT 0,
  pos_y INTEGER NOT NULL DEFAULT 0,
  status public.table_status NOT NULL DEFAULT 'available',
  merged_into_table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, table_number),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_tables_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.table_qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  table_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_hint TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_scanned_at TIMESTAMPTZ,
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_qr_table FOREIGN KEY (tenant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(tenant_id, branch_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_table_qr_codes_token_hash ON public.table_qr_codes(token_hash) WHERE is_active = TRUE;

CREATE TABLE public.table_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  table_id UUID NOT NULL,
  assigned_waiter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  guest_count INTEGER NOT NULL DEFAULT 1 CHECK (guest_count > 0),
  session_token_hash TEXT NOT NULL,
  status public.session_status NOT NULL DEFAULT 'open',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_session_table FOREIGN KEY (tenant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(tenant_id, branch_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_table_sessions_active ON public.table_sessions(branch_id, table_id) WHERE status <> 'closed';

-- ----------------------------------------------------------------------------
-- 4. MENU CATEGORIES, ITEMS, VARIANTS & MODIFIERS
-- ----------------------------------------------------------------------------
CREATE TABLE public.menu_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID, -- NULL means shared across all branches of the tenant
  name_en TEXT NOT NULL,
  name_bn TEXT,
  name_hi TEXT,
  description_en TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID, -- NULL means available across all branches unless overridden
  category_id UUID NOT NULL,
  sku TEXT,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  name_hi TEXT,
  description_en TEXT,
  description_bn TEXT,
  description_hi TEXT,
  image_url TEXT,
  dietary_type public.dietary_type NOT NULL DEFAULT 'veg',
  spice_level INTEGER NOT NULL DEFAULT 1 CHECK (spice_level BETWEEN 0 AND 4),
  base_price_paise BIGINT NOT NULL CHECK (base_price_paise >= 0),
  tax_rate_bps INTEGER NOT NULL DEFAULT 500 CHECK (tax_rate_bps BETWEEN 0 AND 2800),
  kitchen_station public.kitchen_station_type NOT NULL DEFAULT 'hot_kitchen',
  prep_time_minutes INTEGER NOT NULL DEFAULT 15 CHECK (prep_time_minutes > 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_menu_item_category FOREIGN KEY (tenant_id, category_id)
    REFERENCES public.menu_categories(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_menu_items_tenant_category ON public.menu_items(tenant_id, category_id) WHERE is_available = TRUE;

CREATE TABLE public.menu_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  name_hi TEXT,
  price_paise BIGINT NOT NULL CHECK (price_paise >= 0),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_variant_item FOREIGN KEY (tenant_id, menu_item_id)
    REFERENCES public.menu_items(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.modifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  name_hi TEXT,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  min_selections INTEGER NOT NULL DEFAULT 0 CHECK (min_selections >= 0),
  max_selections INTEGER NOT NULL DEFAULT 5 CHECK (max_selections >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id)
);

CREATE TABLE public.modifier_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  modifier_id UUID NOT NULL,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  name_hi TEXT,
  price_delta_paise BIGINT NOT NULL DEFAULT 0 CHECK (price_delta_paise >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_option_modifier FOREIGN KEY (tenant_id, modifier_id)
    REFERENCES public.modifiers(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.menu_item_modifiers (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL,
  modifier_id UUID NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_item_id, modifier_id),
  CONSTRAINT fk_mim_item FOREIGN KEY (tenant_id, menu_item_id)
    REFERENCES public.menu_items(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_mim_modifier FOREIGN KEY (tenant_id, modifier_id)
    REFERENCES public.modifiers(tenant_id, id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 5. ORDERS, IMMUTABLE ORDER ITEMS, MODIFIERS & STATUS HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_number TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  channel public.order_channel NOT NULL,
  table_session_id UUID,
  table_id UUID,
  customer_id UUID, -- FK added after customers table creation
  placed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.order_status NOT NULL DEFAULT 'placed',
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  is_priority BOOLEAN NOT NULL DEFAULT FALSE,
  special_notes TEXT,
  subtotal_paise BIGINT NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  service_charge_paise BIGINT NOT NULL DEFAULT 0 CHECK (service_charge_paise >= 0),
  packaging_paise BIGINT NOT NULL DEFAULT 0 CHECK (packaging_paise >= 0),
  delivery_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_paise >= 0),
  tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  served_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, order_number),
  UNIQUE (tenant_id, branch_id, idempotency_key),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_orders_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_orders_branch_status ON public.orders(branch_id, status, placed_at DESC);
CREATE INDEX idx_orders_session ON public.orders(table_session_id) WHERE table_session_id IS NOT NULL;

CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_id UUID NOT NULL,
  menu_item_id UUID NOT NULL,
  variant_id UUID,
  -- Immutable financial & catalog snapshots at time of order
  item_name_snapshot TEXT NOT NULL,
  variant_name_snapshot TEXT,
  kitchen_station public.kitchen_station_type NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise BIGINT NOT NULL CHECK (unit_price_paise >= 0),
  modifiers_total_paise BIGINT NOT NULL DEFAULT 0 CHECK (modifiers_total_paise >= 0),
  tax_rate_bps INTEGER NOT NULL CHECK (tax_rate_bps >= 0),
  tax_amount_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_amount_paise >= 0),
  line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0),
  special_instructions TEXT,
  item_status public.order_status NOT NULL DEFAULT 'placed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (tenant_id, branch_id, order_id)
    REFERENCES public.orders(tenant_id, branch_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_order_items_order_id ON public.order_items(order_id);

CREATE TABLE public.order_item_modifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_item_id UUID NOT NULL,
  modifier_option_id UUID NOT NULL,
  modifier_name_snapshot TEXT NOT NULL,
  option_name_snapshot TEXT NOT NULL,
  price_delta_paise BIGINT NOT NULL CHECK (price_delta_paise >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_oim_order_item FOREIGN KEY (tenant_id, branch_id, order_item_id)
    REFERENCES public.order_items(tenant_id, branch_id, id) ON DELETE CASCADE
);

CREATE TABLE public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_id UUID NOT NULL,
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  changed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_osh_order FOREIGN KEY (tenant_id, branch_id, order_id)
    REFERENCES public.orders(tenant_id, branch_id, id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 6. KITCHEN DISPLAY SYSTEM (KDS)
-- ----------------------------------------------------------------------------
CREATE TABLE public.kitchen_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  station_type public.kitchen_station_type NOT NULL,
  display_name TEXT NOT NULL,
  printer_ip TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, station_type),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_ks_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.kitchen_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  order_id UUID NOT NULL,
  station_id UUID NOT NULL,
  station_type public.kitchen_station_type NOT NULL,
  ticket_number TEXT NOT NULL,
  table_label TEXT NOT NULL,
  status public.ticket_status NOT NULL DEFAULT 'pending',
  is_priority BOOLEAN NOT NULL DEFAULT FALSE,
  target_prep_seconds INTEGER NOT NULL DEFAULT 900,
  accepted_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, station_id),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_kt_order FOREIGN KEY (tenant_id, branch_id, order_id)
    REFERENCES public.orders(tenant_id, branch_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_kt_station FOREIGN KEY (tenant_id, branch_id, station_id)
    REFERENCES public.kitchen_stations(tenant_id, branch_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_kitchen_tickets_active ON public.kitchen_tickets(branch_id, station_type, status, created_at ASC);

CREATE TABLE public.kitchen_ticket_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  ticket_id UUID NOT NULL,
  order_item_id UUID NOT NULL,
  item_name_snapshot TEXT NOT NULL,
  variant_name_snapshot TEXT,
  modifiers_summary TEXT,
  special_instructions TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status public.ticket_status NOT NULL DEFAULT 'pending',
  ready_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_kti_ticket FOREIGN KEY (tenant_id, branch_id, ticket_id)
    REFERENCES public.kitchen_tickets(tenant_id, branch_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_kti_order_item FOREIGN KEY (tenant_id, branch_id, order_item_id)
    REFERENCES public.order_items(tenant_id, branch_id, id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 7. BILLING: INVOICES, PAYMENTS & REFUNDS
-- ----------------------------------------------------------------------------
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  invoice_number TEXT NOT NULL,
  table_session_id UUID,
  order_id UUID,
  customer_id UUID,
  cashier_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  subtotal_paise BIGINT NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  service_charge_paise BIGINT NOT NULL DEFAULT 0 CHECK (service_charge_paise >= 0),
  cgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  tip_paise BIGINT NOT NULL DEFAULT 0 CHECK (tip_paise >= 0),
  grand_total_paise BIGINT NOT NULL CHECK (grand_total_paise >= 0),
  amount_paid_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  pdf_storage_path TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, invoice_number),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_invoices_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  invoice_id UUID NOT NULL,
  order_item_id UUID,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise BIGINT NOT NULL CHECK (unit_price_paise >= 0),
  tax_rate_bps INTEGER NOT NULL DEFAULT 0,
  tax_amount_paise BIGINT NOT NULL DEFAULT 0,
  total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
  CONSTRAINT fk_ii_invoice FOREIGN KEY (tenant_id, branch_id, invoice_id)
    REFERENCES public.invoices(tenant_id, branch_id, id) ON DELETE CASCADE
);

CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  invoice_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  method public.payment_method NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  tendered_paise BIGINT,
  change_returned_paise BIGINT DEFAULT 0 CHECK (change_returned_paise >= 0),
  status public.payment_tx_status NOT NULL DEFAULT 'pending',
  gateway_order_id TEXT,
  gateway_payment_id TEXT UNIQUE,
  gateway_signature TEXT,
  processed_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, branch_id, idempotency_key),
  UNIQUE (tenant_id, branch_id, id),
  CONSTRAINT fk_payments_invoice FOREIGN KEY (tenant_id, branch_id, invoice_id)
    REFERENCES public.invoices(tenant_id, branch_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  payment_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  reason TEXT NOT NULL,
  gateway_refund_id TEXT UNIQUE,
  status public.payment_tx_status NOT NULL DEFAULT 'pending',
  approved_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, branch_id, idempotency_key),
  CONSTRAINT fk_refunds_payment FOREIGN KEY (tenant_id, branch_id, payment_id)
    REFERENCES public.payments(tenant_id, branch_id, id) ON DELETE RESTRICT
);

-- ----------------------------------------------------------------------------
-- RLS POLICIES FOR RESTAURANT, MENU, ORDERS, KDS & BILLING
-- ----------------------------------------------------------------------------
ALTER TABLE public.restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_ticket_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

-- Branch-scoped standard policies
CREATE POLICY "settings_branch_select" ON public.restaurant_settings
  FOR SELECT TO authenticated USING (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "settings_branch_manage" ON public.restaurant_settings
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'settings:manage'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'settings:manage'));

CREATE POLICY "tables_branch_select" ON public.restaurant_tables
  FOR SELECT TO authenticated USING (public.has_branch_access(tenant_id, branch_id));
CREATE POLICY "tables_branch_manage" ON public.restaurant_tables
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'tables:manage'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'tables:manage'));

CREATE POLICY "qr_codes_branch_access" ON public.table_qr_codes
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'tables:manage'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'tables:manage'));

CREATE POLICY "sessions_branch_access" ON public.table_sessions
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

-- Tenant-scoped Menu policies
CREATE POLICY "menu_categories_select" ON public.menu_categories
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "menu_categories_manage" ON public.menu_categories
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

CREATE POLICY "menu_items_select" ON public.menu_items
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "menu_items_manage" ON public.menu_items
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

CREATE POLICY "menu_variants_select" ON public.menu_variants
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "menu_variants_manage" ON public.menu_variants
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

CREATE POLICY "modifiers_select" ON public.modifiers
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "modifiers_manage" ON public.modifiers
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

CREATE POLICY "modifier_options_select" ON public.modifier_options
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "modifier_options_manage" ON public.modifier_options
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

CREATE POLICY "menu_item_modifiers_select" ON public.menu_item_modifiers
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "menu_item_modifiers_manage" ON public.menu_item_modifiers
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'menu:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'menu:manage'));

-- Orders, KDS & Billing branch-scoped policies
CREATE POLICY "orders_branch_access" ON public.orders
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "order_items_branch_access" ON public.order_items
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "order_item_modifiers_branch_access" ON public.order_item_modifiers
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "order_status_history_branch_access" ON public.order_status_history
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "kitchen_stations_branch_access" ON public.kitchen_stations
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

-- Station-restricted KDS access: Chefs only see tickets for their assigned stations (owners/managers see all)
CREATE POLICY "kitchen_tickets_station_access" ON public.kitchen_tickets
  FOR ALL TO authenticated
  USING (
    public.has_branch_access(tenant_id, branch_id)
    AND (
      public.has_permission(tenant_id, 'kitchen:manage_all')
      OR EXISTS (
        SELECT 1 FROM public.memberships m
        WHERE m.tenant_id = kitchen_tickets.tenant_id
          AND m.user_id = auth.uid()
          AND kitchen_tickets.station_type = ANY(m.allowed_station_types)
      )
    )
  )
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "kitchen_ticket_items_branch_access" ON public.kitchen_ticket_items
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "invoices_branch_access" ON public.invoices
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "invoice_items_branch_access" ON public.invoice_items
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "payments_branch_access" ON public.payments
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

CREATE POLICY "refunds_branch_manage" ON public.refunds
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'billing:refund'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'billing:refund'));

-- Triggers
CREATE TRIGGER trg_settings_updated_at BEFORE UPDATE ON public.restaurant_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tables_updated_at BEFORE UPDATE ON public.restaurant_tables FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_menu_categories_updated_at BEFORE UPDATE ON public.menu_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_menu_items_updated_at BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_kitchen_tickets_updated_at BEFORE UPDATE ON public.kitchen_tickets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();-- ============================================================================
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
CREATE TRIGGER trg_delivery_updated_at BEFORE UPDATE ON public.delivery_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();-- ============================================================================
-- MIGRATION 004: Canonical RBAC Permissions & SaaS Subscription Plans
-- ============================================================================

INSERT INTO public.permissions (code, module, description) VALUES
  ('settings:manage', 'settings', 'Manage restaurant profile, tax rules, and operational settings'),
  ('branches:manage', 'branches', 'Create and configure restaurant branches'),
  ('roles:manage', 'roles', 'Create and assign custom RBAC roles'),
  ('staff:manage', 'staff', 'Manage employees, shifts, attendance, and payroll'),
  ('tables:manage', 'tables', 'Manage floor plans, tables, and QR code tokens'),
  ('menu:manage', 'menu', 'Manage categories, dishes, pricing, variants, and modifiers'),
  ('orders:read', 'orders', 'View active and historical orders'),
  ('orders:manage', 'orders', 'Create, update, prioritize, and cancel orders'),
  ('kitchen:operate', 'kitchen', 'Operate assigned KDS station tickets'),
  ('kitchen:manage_all', 'kitchen', 'View and override all kitchen stations'),
  ('billing:operate', 'billing', 'Generate invoices, split bills, and capture payments'),
  ('billing:refund', 'billing', 'Issue payment refunds and void settled invoices'),
  ('inventory:read', 'inventory', 'View stock balances and movement ledger'),
  ('inventory:manage', 'inventory', 'Adjust stock, record wastage, and manage recipes'),
  ('procurement:manage', 'procurement', 'Create purchase orders and receive supplier goods'),
  ('crm:manage', 'crm', 'Manage customer profiles, coupons, and loyalty rewards'),
  ('delivery:manage', 'delivery', 'Assign riders and manage delivery dispatches'),
  ('analytics:read', 'analytics', 'View financial reports, sales analytics, and AI insights'),
  ('audit:read', 'audit', 'View immutable tenant audit logs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.plans (
  code, name, description, price_monthly_paise, price_yearly_paise,
  max_branches, max_tables_per_branch, max_staff_users, features
) VALUES
  (
    'starter',
    'Starter Single-Outlet',
    'Complete QR Ordering, POS, and KDS for single-location restaurants.',
    299900,
    2999000,
    1,
    30,
    15,
    '{"qr_ordering": true, "pos": true, "kds": true, "inventory": false, "ai_insights": false}'::jsonb
  ),
  (
    'growth',
    'Growth Hospitality',
    'Multi-branch operations with recipe inventory ledger, CRM loyalty, and delivery.',
    699900,
    6999000,
    5,
    80,
    60,
    '{"qr_ordering": true, "pos": true, "kds": true, "inventory": true, "ai_insights": true}'::jsonb
  ),
  (
    'enterprise',
    'Enterprise Group',
    'Unlimited branches, custom RBAC roles, AI demand forecasting, and priority SLA.',
    1499900,
    14999000,
    50,
    250,
    500,
    '{"qr_ordering": true, "pos": true, "kds": true, "inventory": true, "ai_insights": true, "custom_roles": true}'::jsonb
  )
ON CONFLICT (code) DO NOTHING;-- ============================================================================
-- MIGRATION 005: Atomic Tenant Onboarding, Default Roles & Kitchen Stations RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.bootstrap_restaurant_tenant(
  p_owner_user_id UUID,
  p_owner_email TEXT,
  p_owner_full_name TEXT,
  p_owner_phone TEXT,
  p_restaurant_name TEXT,
  p_slug TEXT,
  p_gstin TEXT,
  p_plan_code TEXT,
  p_is_single_tenant_mode BOOLEAN,
  p_branch_name TEXT,
  p_branch_code TEXT,
  p_address_line1 TEXT,
  p_city TEXT,
  p_state TEXT,
  p_postal_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id UUID;
  v_tenant_id UUID;
  v_branch_id UUID;
  v_owner_role_id UUID;
  v_manager_role_id UUID;
  v_cashier_role_id UUID;
  v_waiter_role_id UUID;
  v_chef_role_id UUID;
  v_membership_id UUID;
BEGIN
  -- 1. Resolve target SaaS subscription plan
  SELECT id INTO v_plan_id
  FROM public.plans
  WHERE code = COALESCE(NULLIF(p_plan_code, ''), 'growth')
    AND is_active = TRUE
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or inactive subscription plan code: %', p_plan_code;
  END IF;

  -- 2. Ensure user profile exists
  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (p_owner_user_id, p_owner_email, p_owner_full_name, NULLIF(p_owner_phone, ''))
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  -- 3. Create Tenant
  INSERT INTO public.tenants (
    slug, name, gstin, owner_email, owner_phone, status, is_single_tenant_mode
  )
  VALUES (
    LOWER(TRIM(p_slug)),
    TRIM(p_restaurant_name),
    NULLIF(UPPER(TRIM(p_gstin)), ''),
    LOWER(TRIM(p_owner_email)),
    NULLIF(TRIM(p_owner_phone), ''),
    'trial',
    COALESCE(p_is_single_tenant_mode, FALSE)
  )
  RETURNING id INTO v_tenant_id;

  -- 4. Create Trial Subscription
  INSERT INTO public.subscriptions (tenant_id, plan_id, status, billing_interval)
  VALUES (v_tenant_id, v_plan_id, 'trialing', 'monthly');

  -- 5. Provision System RBAC Roles for the Tenant
  INSERT INTO public.roles (tenant_id, code, name, description, is_system_role)
  VALUES (v_tenant_id, 'owner', 'Restaurant Owner', 'Full tenant-wide control across all branches and billing', TRUE)
  RETURNING id INTO v_owner_role_id;

  INSERT INTO public.roles (tenant_id, code, name, description, is_system_role)
  VALUES (v_tenant_id, 'branch_manager', 'Branch Manager', 'Full operational control for assigned branches', TRUE)
  RETURNING id INTO v_manager_role_id;

  INSERT INTO public.roles (tenant_id, code, name, description, is_system_role)
  VALUES (v_tenant_id, 'cashier', 'POS Cashier', 'Order entry, split billing, invoice generation, and payment capture', TRUE)
  RETURNING id INTO v_cashier_role_id;

  INSERT INTO public.roles (tenant_id, code, name, description, is_system_role)
  VALUES (v_tenant_id, 'waiter', 'Floor Steward / Waiter', 'Table management, dine-in ordering, and service alerts', TRUE)
  RETURNING id INTO v_waiter_role_id;

  INSERT INTO public.roles (tenant_id, code, name, description, is_system_role)
  VALUES (v_tenant_id, 'kitchen_chef', 'Kitchen Station Chef', 'Station-scoped KDS ticket preparation and status updates', TRUE)
  RETURNING id INTO v_chef_role_id;

  -- 6. Map Canonical Permissions to Roles
  -- Owner gets every permission
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_owner_role_id, id FROM public.permissions;

  -- Branch Manager gets all operational permissions except tenant-wide roles & refunds override
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_manager_role_id, id FROM public.permissions
  WHERE code NOT IN ('roles:manage');

  -- Cashier
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_cashier_role_id, id FROM public.permissions
  WHERE code IN ('orders:read', 'orders:manage', 'billing:operate', 'crm:manage', 'delivery:manage');

  -- Waiter
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_waiter_role_id, id FROM public.permissions
  WHERE code IN ('orders:read', 'orders:manage', 'tables:manage');

  -- Kitchen Chef
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_chef_role_id, id FROM public.permissions
  WHERE code IN ('orders:read', 'kitchen:operate');

  -- 7. Assign Owner Membership (all_branches = TRUE)
  INSERT INTO public.memberships (
    tenant_id, user_id, role_id, all_branches, allowed_station_types, status
  )
  VALUES (
    v_tenant_id,
    p_owner_user_id,
    v_owner_role_id,
    TRUE,
    ARRAY['hot_kitchen', 'chinese', 'tandoor', 'beverage', 'dessert']::public.kitchen_station_type[],
    'active'
  )
  RETURNING id INTO v_membership_id;

  -- 8. Create Primary Branch
  INSERT INTO public.branches (
    tenant_id, code, name, address_line1, city, state, postal_code
  )
  VALUES (
    v_tenant_id,
    UPPER(TRIM(p_branch_code)),
    TRIM(p_branch_name),
    TRIM(p_address_line1),
    TRIM(p_city),
    TRIM(p_state),
    TRIM(p_postal_code)
  )
  RETURNING id INTO v_branch_id;

  -- 9. Initialize Branch Operational & GST Settings (5% GST = 2.5% CGST + 2.5% SGST)
  INSERT INTO public.restaurant_settings (tenant_id, branch_id)
  VALUES (v_tenant_id, v_branch_id);

  -- 10. Provision Default Kitchen Stations
  INSERT INTO public.kitchen_stations (tenant_id, branch_id, station_type, display_name)
  VALUES
    (v_tenant_id, v_branch_id, 'hot_kitchen', 'Hot Kitchen'),
    (v_tenant_id, v_branch_id, 'chinese', 'Wok & Chinese'),
    (v_tenant_id, v_branch_id, 'tandoor', 'Tandoor & Grill'),
    (v_tenant_id, v_branch_id, 'beverage', 'Beverage & Barista'),
    (v_tenant_id, v_branch_id, 'dessert', 'Patisserie & Dessert');

  -- 11. Record Audit Log
  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    v_tenant_id,
    v_branch_id,
    p_owner_user_id,
    'tenant.bootstrapped',
    'tenant',
    v_tenant_id::text,
    jsonb_build_object('slug', LOWER(TRIM(p_slug)), 'plan', p_plan_code, 'primary_branch_id', v_branch_id)
  );

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'branch_id', v_branch_id,
    'membership_id', v_membership_id,
    'owner_role_id', v_owner_role_id
  );
END;
$$;-- ============================================================================
-- MIGRATION 006: Atomic QR Order + Station Ticket RPC, Service Requests & Realtime
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enable Supabase Realtime on Operational Tables
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE
      public.orders,
      public.order_items,
      public.kitchen_tickets,
      public.kitchen_ticket_items,
      public.restaurant_tables,
      public.table_sessions,
      public.notifications;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Atomic Customer QR Order & Kitchen Station Ticket Creation RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_customer_qr_order(
  p_qr_token_hash TEXT,
  p_idempotency_key TEXT,
  p_items JSONB,
  p_special_notes TEXT DEFAULT NULL,
  p_payment_preference TEXT DEFAULT 'pay_later',
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr RECORD;
  v_tenant RECORD;
  v_settings RECORD;
  v_session_id UUID;
  v_existing_order RECORD;
  v_order_id UUID;
  v_order_number TEXT;
  v_customer_id UUID := NULL;
  v_initial_status public.order_status;
  v_subtotal_paise BIGINT := 0;
  v_tax_total_paise BIGINT := 0;
  v_service_charge_paise BIGINT := 0;
  v_grand_total_paise BIGINT := 0;
  v_item JSONB;
  v_menu_item RECORD;
  v_variant RECORD;
  v_mod_option RECORD;
  v_mod_opt_id TEXT;
  v_qty INTEGER;
  v_unit_price_paise BIGINT;
  v_modifiers_paise BIGINT;
  v_line_subtotal_paise BIGINT;
  v_line_tax_paise BIGINT;
  v_line_total_paise BIGINT;
  v_order_item_id UUID;
  v_station RECORD;
  v_ticket_id UUID;
  v_ticket_number TEXT;
  v_seq BIGINT;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item.';
  END IF;

  -- 1. Validate Active QR Code & Table
  SELECT
    qr.id AS qr_id,
    qr.tenant_id,
    qr.branch_id,
    qr.table_id,
    rt.table_number,
    rt.is_active AS table_active
  INTO v_qr
  FROM public.table_qr_codes qr
  JOIN public.restaurant_tables rt ON rt.id = qr.table_id
  WHERE qr.token_hash = p_qr_token_hash
    AND qr.is_active = TRUE
  LIMIT 1;

  IF v_qr IS NULL OR v_qr.table_active = FALSE THEN
    RAISE EXCEPTION 'Invalid or deactivated table QR code.';
  END IF;

  -- 2. Validate Active Tenant Subscription Status
  SELECT id, status INTO v_tenant
  FROM public.tenants
  WHERE id = v_qr.tenant_id;

  IF v_tenant IS NULL OR v_tenant.status NOT IN ('trial', 'active', 'past_due') THEN
    RAISE EXCEPTION 'Restaurant ordering is currently unavailable.';
  END IF;

  -- 3. Idempotency Guard: Return existing order if already committed
  SELECT id, order_number, status, payment_status, total_paise, table_session_id
  INTO v_existing_order
  FROM public.orders
  WHERE tenant_id = v_qr.tenant_id
    AND branch_id = v_qr.branch_id
    AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_order IS NOT NULL THEN
    RETURN jsonb_build_object(
      'order_id', v_existing_order.id,
      'order_number', v_existing_order.order_number,
      'status', v_existing_order.status,
      'payment_status', v_existing_order.payment_status,
      'total_paise', v_existing_order.total_paise,
      'table_session_id', v_existing_order.table_session_id,
      'deduplicated', TRUE
    );
  END IF;

  -- 4. Load Branch Settings
  SELECT * INTO v_settings
  FROM public.restaurant_settings
  WHERE tenant_id = v_qr.tenant_id
    AND branch_id = v_qr.branch_id;

  IF p_payment_preference = 'cash' AND COALESCE(v_settings.allow_cash_on_qr, TRUE) = FALSE THEN
    RAISE EXCEPTION 'Cash payment is disabled for QR orders at this branch.';
  END IF;

  -- 5. Resolve or Open Active Table Session (Supports multiple orders per table visit)
  SELECT id INTO v_session_id
  FROM public.table_sessions
  WHERE tenant_id = v_qr.tenant_id
    AND branch_id = v_qr.branch_id
    AND table_id = v_qr.table_id
    AND status IN ('open', 'bill_requested')
  ORDER BY opened_at DESC
  LIMIT 1;

  IF v_session_id IS NULL THEN
    INSERT INTO public.table_sessions (
      tenant_id, branch_id, table_id, session_token_hash, status
    )
    VALUES (
      v_qr.tenant_id,
      v_qr.branch_id,
      v_qr.table_id,
      encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'),
      'open'
    )
    RETURNING id INTO v_session_id;
  END IF;

  UPDATE public.restaurant_tables
  SET status = 'occupied'
  WHERE id = v_qr.table_id
    AND status = 'available';

  UPDATE public.table_qr_codes
  SET last_scanned_at = NOW()
  WHERE id = v_qr.qr_id;

  -- 6. Optional Customer CRM / Loyalty Profile Link
  IF NULLIF(TRIM(COALESCE(p_customer_phone, '')), '') IS NOT NULL THEN
    INSERT INTO public.customers (tenant_id, full_name, phone, referral_code)
    VALUES (
      v_qr.tenant_id,
      COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Guest Diner'),
      TRIM(p_customer_phone),
      UPPER(SUBSTRING(encode(gen_random_bytes(5), 'hex') FROM 1 FOR 8))
    )
    ON CONFLICT (tenant_id, phone) DO UPDATE
      SET full_name = COALESCE(NULLIF(TRIM(p_customer_name), ''), public.customers.full_name)
    RETURNING id INTO v_customer_id;

    INSERT INTO public.loyalty_accounts (tenant_id, customer_id)
    VALUES (v_qr.tenant_id, v_customer_id)
    ON CONFLICT (customer_id) DO NOTHING;
  END IF;

  -- 7. Generate Sequential Branch Order Number
  SELECT COUNT(*) + 1 INTO v_seq
  FROM public.orders
  WHERE branch_id = v_qr.branch_id;

  v_order_number := 'ORD-' || TO_CHAR(NOW(), 'YYMMDD') || '-' || LPAD(v_seq::text, 4, '0');
  v_initial_status := CASE
    WHEN COALESCE(v_settings.auto_accept_qr_orders, FALSE) THEN 'accepted'::public.order_status
    ELSE 'placed'::public.order_status
  END;

  -- 8. Insert Order Header (Totals updated immediately after item validation)
  INSERT INTO public.orders (
    tenant_id,
    branch_id,
    order_number,
    idempotency_key,
    channel,
    table_session_id,
    table_id,
    customer_id,
    status,
    payment_status,
    special_notes,
    subtotal_paise,
    tax_paise,
    total_paise,
    accepted_at
  )
  VALUES (
    v_qr.tenant_id,
    v_qr.branch_id,
    v_order_number,
    p_idempotency_key,
    'qr_table',
    v_session_id,
    v_qr.table_id,
    v_customer_id,
    v_initial_status,
    'unpaid',
    NULLIF(TRIM(COALESCE(p_special_notes, '')), ''),
    0,
    0,
    0,
    CASE WHEN v_initial_status = 'accepted' THEN NOW() ELSE NULL END
  )
  RETURNING id INTO v_order_id;

  -- 9. Validate Each Item Against Live Menu Catalog & Compute Integer Paise Totals
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity: %', v_qty;
    END IF;

    SELECT * INTO v_menu_item
    FROM public.menu_items
    WHERE id = (v_item->>'menuItemId')::uuid
      AND tenant_id = v_qr.tenant_id
      AND is_available = TRUE;

    IF v_menu_item IS NULL THEN
      RAISE EXCEPTION 'One or more selected dishes are currently unavailable or sold out.';
    END IF;

    v_unit_price_paise := v_menu_item.base_price_paise;
    v_variant := NULL;

    IF NULLIF(COALESCE(v_item->>'variantId', ''), '') IS NOT NULL THEN
      SELECT * INTO v_variant
      FROM public.menu_variants
      WHERE id = (v_item->>'variantId')::uuid
        AND tenant_id = v_qr.tenant_id
        AND menu_item_id = v_menu_item.id
        AND is_available = TRUE;

      IF v_variant IS NULL THEN
        RAISE EXCEPTION 'Selected dish portion variant is unavailable.';
      END IF;

      v_unit_price_paise := v_variant.price_paise;
    END IF;

    -- Sum modifier option deltas server-side
    v_modifiers_paise := 0;
    IF v_item ? 'modifierOptionIds' AND jsonb_typeof(v_item->'modifierOptionIds') = 'array' THEN
      FOR v_mod_opt_id IN SELECT jsonb_array_elements_text(v_item->'modifierOptionIds')
      LOOP
        SELECT mo.*, m.name_en AS modifier_group_name
        INTO v_mod_option
        FROM public.modifier_options mo
        JOIN public.modifiers m ON m.id = mo.modifier_id
        JOIN public.menu_item_modifiers mim ON mim.modifier_id = m.id
        WHERE mo.id = v_mod_opt_id::uuid
          AND mo.tenant_id = v_qr.tenant_id
          AND mim.menu_item_id = v_menu_item.id
          AND mo.is_available = TRUE;

        IF v_mod_option IS NULL THEN
          RAISE EXCEPTION 'Invalid or unavailable modifier option selected.';
        END IF;

        v_modifiers_paise := v_modifiers_paise + v_mod_option.price_delta_paise;
      END LOOP;
    END IF;

    v_line_subtotal_paise := (v_unit_price_paise + v_modifiers_paise) * v_qty;
    v_line_tax_paise := ROUND((v_line_subtotal_paise * v_menu_item.tax_rate_bps)::numeric / 10000)::bigint;
    v_line_total_paise := v_line_subtotal_paise + v_line_tax_paise;

    INSERT INTO public.order_items (
      tenant_id,
      branch_id,
      order_id,
      menu_item_id,
      variant_id,
      item_name_snapshot,
      variant_name_snapshot,
      kitchen_station,
      quantity,
      unit_price_paise,
      modifiers_total_paise,
      tax_rate_bps,
      tax_amount_paise,
      line_total_paise,
      special_instructions,
      item_status
    )
    VALUES (
      v_qr.tenant_id,
      v_qr.branch_id,
      v_order_id,
      v_menu_item.id,
      CASE WHEN v_variant IS NOT NULL THEN v_variant.id ELSE NULL END,
      v_menu_item.name_en,
      CASE WHEN v_variant IS NOT NULL THEN v_variant.name_en ELSE NULL END,
      v_menu_item.kitchen_station,
      v_qty,
      v_unit_price_paise,
      v_modifiers_paise,
      v_menu_item.tax_rate_bps,
      v_line_tax_paise,
      v_line_total_paise,
      NULLIF(TRIM(COALESCE(v_item->>'specialInstructions', '')), ''),
      v_initial_status
    )
    RETURNING id INTO v_order_item_id;

    -- Persist immutable modifier snapshots
    IF v_item ? 'modifierOptionIds' AND jsonb_typeof(v_item->'modifierOptionIds') = 'array' THEN
      FOR v_mod_opt_id IN SELECT jsonb_array_elements_text(v_item->'modifierOptionIds')
      LOOP
        SELECT mo.*, m.name_en AS modifier_group_name
        INTO v_mod_option
        FROM public.modifier_options mo
        JOIN public.modifiers m ON m.id = mo.modifier_id
        WHERE mo.id = v_mod_opt_id::uuid;

        INSERT INTO public.order_item_modifiers (
          tenant_id,
          branch_id,
          order_item_id,
          modifier_option_id,
          modifier_name_snapshot,
          option_name_snapshot,
          price_delta_paise
        )
        VALUES (
          v_qr.tenant_id,
          v_qr.branch_id,
          v_order_item_id,
          v_mod_option.id,
          v_mod_option.modifier_group_name,
          v_mod_option.name_en,
          v_mod_option.price_delta_paise
        );
      END LOOP;
    END IF;

    v_subtotal_paise := v_subtotal_paise + v_line_subtotal_paise;
    v_tax_total_paise := v_tax_total_paise + v_line_tax_paise;
  END LOOP;

  -- 10. Compute Service Charge & Final Order Total
  v_service_charge_paise := ROUND(
    (v_subtotal_paise * COALESCE(v_settings.service_charge_bps, 0))::numeric / 10000
  )::bigint;
  v_grand_total_paise := v_subtotal_paise + v_service_charge_paise + v_tax_total_paise;

  UPDATE public.orders
  SET subtotal_paise = v_subtotal_paise,
      service_charge_paise = v_service_charge_paise,
      tax_paise = v_tax_total_paise,
      total_paise = v_grand_total_paise
  WHERE id = v_order_id;

  -- 11. Record Order Status History
  INSERT INTO public.order_status_history (
    tenant_id, branch_id, order_id, from_status, to_status, note
  )
  VALUES (
    v_qr.tenant_id,
    v_qr.branch_id,
    v_order_id,
    NULL,
    v_initial_status,
    'Submitted via Customer Table QR (' || v_qr.table_number || ')'
  );

  -- 12. Atomically Route Items into Station-Specific Kitchen Tickets
  FOR v_station IN
    SELECT DISTINCT
      oi.kitchen_station,
      ks.id AS station_id
    FROM public.order_items oi
    JOIN public.kitchen_stations ks
      ON ks.branch_id = v_qr.branch_id
     AND ks.station_type = oi.kitchen_station
    WHERE oi.order_id = v_order_id
  LOOP
    v_ticket_number := v_order_number || '-' || UPPER(SUBSTRING(v_station.kitchen_station::text FROM 1 FOR 3));

    INSERT INTO public.kitchen_tickets (
      tenant_id,
      branch_id,
      order_id,
      station_id,
      station_type,
      ticket_number,
      table_label,
      status,
      accepted_at
    )
    VALUES (
      v_qr.tenant_id,
      v_qr.branch_id,
      v_order_id,
      v_station.station_id,
      v_station.kitchen_station,
      v_ticket_number,
      'Table ' || v_qr.table_number,
      CASE WHEN v_initial_status = 'accepted' THEN 'accepted'::public.ticket_status ELSE 'pending'::public.ticket_status END,
      CASE WHEN v_initial_status = 'accepted' THEN NOW() ELSE NULL END
    )
    RETURNING id INTO v_ticket_id;

    INSERT INTO public.kitchen_ticket_items (
      tenant_id,
      branch_id,
      ticket_id,
      order_item_id,
      item_name_snapshot,
      variant_name_snapshot,
      modifiers_summary,
      special_instructions,
      quantity,
      status
    )
    SELECT
      v_qr.tenant_id,
      v_qr.branch_id,
      v_ticket_id,
      oi.id,
      oi.item_name_snapshot,
      oi.variant_name_snapshot,
      (
        SELECT STRING_AGG(oim.option_name_snapshot, ', ')
        FROM public.order_item_modifiers oim
        WHERE oim.order_item_id = oi.id
      ),
      oi.special_instructions,
      oi.quantity,
      CASE WHEN v_initial_status = 'accepted' THEN 'accepted'::public.ticket_status ELSE 'pending'::public.ticket_status END
    FROM public.order_items oi
    WHERE oi.order_id = v_order_id
      AND oi.kitchen_station = v_station.kitchen_station;
  END LOOP;

  -- 13. Broadcast Real-Time Staff Notification
  INSERT INTO public.notifications (
    tenant_id, branch_id, notification_type, title, body, payload
  )
  VALUES (
    v_qr.tenant_id,
    v_qr.branch_id,
    'new_qr_order',
    'New QR Order • Table ' || v_qr.table_number,
    v_order_number || ' placed via table QR scan.',
    jsonb_build_object(
      'order_id', v_order_id,
      'order_number', v_order_number,
      'table_id', v_qr.table_id,
      'table_number', v_qr.table_number,
      'total_paise', v_grand_total_paise
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', v_initial_status,
    'payment_status', 'unpaid',
    'total_paise', v_grand_total_paise,
    'table_session_id', v_session_id,
    'deduplicated', FALSE
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Customer Table Service Request RPC (Waiter, Water, Extra Plate, Bill)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_table_service_request(
  p_qr_token_hash TEXT,
  p_request_type TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr RECORD;
  v_title TEXT;
  v_notif_id UUID;
BEGIN
  IF p_request_type NOT IN ('call_waiter', 'request_water', 'extra_plate', 'request_bill') THEN
    RAISE EXCEPTION 'Unsupported service request type: %', p_request_type;
  END IF;

  SELECT qr.tenant_id, qr.branch_id, qr.table_id, rt.table_number
  INTO v_qr
  FROM public.table_qr_codes qr
  JOIN public.restaurant_tables rt ON rt.id = qr.table_id
  WHERE qr.token_hash = p_qr_token_hash
    AND qr.is_active = TRUE
    AND rt.is_active = TRUE
  LIMIT 1;

  IF v_qr IS NULL THEN
    RAISE EXCEPTION 'Invalid table QR code.';
  END IF;

  IF p_request_type = 'request_bill' THEN
    UPDATE public.restaurant_tables
    SET status = 'bill_requested'
    WHERE id = v_qr.table_id;

    UPDATE public.table_sessions
    SET status = 'bill_requested'
    WHERE table_id = v_qr.table_id
      AND status = 'open';
  END IF;

  v_title := CASE p_request_type
    WHEN 'call_waiter' THEN 'Waiter Requested • Table ' || v_qr.table_number
    WHEN 'request_water' THEN 'Water Requested • Table ' || v_qr.table_number
    WHEN 'extra_plate' THEN 'Extra Plates Requested • Table ' || v_qr.table_number
    WHEN 'request_bill' THEN 'Bill Requested • Table ' || v_qr.table_number
  END;

  INSERT INTO public.notifications (
    tenant_id, branch_id, notification_type, title, body, payload
  )
  VALUES (
    v_qr.tenant_id,
    v_qr.branch_id,
    'table_service_request',
    v_title,
    COALESCE(NULLIF(TRIM(COALESCE(p_notes, '')), ''), 'Guest requested assistance from Table ' || v_qr.table_number),
    jsonb_build_object(
      'table_id', v_qr.table_id,
      'table_number', v_qr.table_number,
      'request_type', p_request_type
    )
  )
  RETURNING id INTO v_notif_id;

  RETURN jsonb_build_object(
    'notification_id', v_notif_id,
    'table_number', v_qr.table_number,
    'request_type', p_request_type
  );
END;
$$;-- ============================================================================
-- MIGRATION 007: Atomic Kitchen Display System (KDS) State Machine RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Advance Ticket-Level Status (Accept -> Preparing -> Ready -> Completed)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_kitchen_ticket_status(
  p_ticket_id UUID,
  p_next_status public.ticket_status,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket RECORD;
  v_order RECORD;
  v_has_access BOOLEAN;
  v_all_tickets_ready BOOLEAN;
  v_any_ticket_preparing BOOLEAN;
  v_new_order_status public.order_status;
  v_table_number TEXT;
BEGIN
  SELECT * INTO v_ticket
  FROM public.kitchen_tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF v_ticket IS NULL THEN
    RAISE EXCEPTION 'Kitchen ticket not found: %', p_ticket_id;
  END IF;

  -- Verify user belongs to tenant/branch and is authorized for this station
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.role_permissions rp ON rp.role_id = m.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE m.tenant_id = v_ticket.tenant_id
      AND m.user_id = p_actor_user_id
      AND m.status = 'active'
      AND (m.all_branches = TRUE OR v_ticket.branch_id = ANY(m.allowed_branch_ids))
      AND (
        p.code = 'kitchen:manage_all'
        OR (p.code = 'kitchen:operate' AND v_ticket.station_type = ANY(m.allowed_station_types))
      )
  ) INTO v_has_access;

  IF NOT v_has_access THEN
    RAISE EXCEPTION 'Access denied: User is not authorized for kitchen station %.', v_ticket.station_type;
  END IF;

  -- Validate allowed state transitions
  IF v_ticket.status = 'cancelled' OR v_ticket.status = 'completed' THEN
    RAISE EXCEPTION 'Cannot transition ticket from terminal status %.', v_ticket.status;
  END IF;

  UPDATE public.kitchen_tickets
  SET status = p_next_status,
      accepted_at = CASE WHEN p_next_status = 'accepted' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
      started_at = CASE WHEN p_next_status = 'preparing' AND started_at IS NULL THEN NOW() ELSE started_at END,
      ready_at = CASE WHEN p_next_status = 'ready' AND ready_at IS NULL THEN NOW() ELSE ready_at END,
      completed_at = CASE WHEN p_next_status = 'completed' AND completed_at IS NULL THEN NOW() ELSE completed_at END
  WHERE id = p_ticket_id;

  -- Cascade status to ticket items and underlying order items
  UPDATE public.kitchen_ticket_items
  SET status = p_next_status,
      ready_at = CASE WHEN p_next_status IN ('ready', 'completed') AND ready_at IS NULL THEN NOW() ELSE ready_at END
  WHERE ticket_id = p_ticket_id
    AND status <> 'cancelled';

  UPDATE public.order_items oi
  SET item_status = CASE p_next_status
    WHEN 'accepted' THEN 'accepted'::public.order_status
    WHEN 'preparing' THEN 'preparing'::public.order_status
    WHEN 'ready' THEN 'ready'::public.order_status
    WHEN 'completed' THEN 'ready'::public.order_status
    ELSE oi.item_status
  END
  FROM public.kitchen_ticket_items kti
  WHERE kti.ticket_id = p_ticket_id
    AND kti.order_item_id = oi.id;

  -- Re-evaluate parent order aggregate status across ALL station tickets
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_ticket.order_id
  FOR UPDATE;

  SELECT
    BOOL_AND(status IN ('ready', 'completed')),
    BOOL_OR(status IN ('accepted', 'preparing', 'ready', 'completed'))
  INTO v_all_tickets_ready, v_any_ticket_preparing
  FROM public.kitchen_tickets
  WHERE order_id = v_ticket.order_id
    AND status <> 'cancelled';

  v_new_order_status := v_order.status;

  IF v_all_tickets_ready AND v_order.status IN ('placed', 'accepted', 'preparing') THEN
    v_new_order_status := 'ready';
  ELSIF v_any_ticket_preparing AND v_order.status IN ('placed', 'accepted') AND p_next_status = 'preparing' THEN
    v_new_order_status := 'preparing';
  ELSIF p_next_status = 'accepted' AND v_order.status = 'placed' THEN
    v_new_order_status := 'accepted';
  END IF;

  IF v_new_order_status <> v_order.status THEN
    UPDATE public.orders
    SET status = v_new_order_status,
        accepted_at = CASE WHEN v_new_order_status = 'accepted' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
        ready_at = CASE WHEN v_new_order_status = 'ready' AND ready_at IS NULL THEN NOW() ELSE ready_at END
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (
      tenant_id, branch_id, order_id, from_status, to_status, changed_by_user_id, note
    )
    VALUES (
      v_ticket.tenant_id,
      v_ticket.branch_id,
      v_order.id,
      v_order.status,
      v_new_order_status,
      p_actor_user_id,
      'Updated via KDS station ' || v_ticket.station_type::text
    );

    -- Notify floor stewards when entire order is ready for pickup
    IF v_new_order_status = 'ready' THEN
      SELECT table_number INTO v_table_number
      FROM public.restaurant_tables
      WHERE id = v_order.table_id;

      INSERT INTO public.notifications (
        tenant_id, branch_id, notification_type, title, body, payload
      )
      VALUES (
        v_ticket.tenant_id,
        v_ticket.branch_id,
        'order_ready_for_pickup',
        'Order Ready • ' || COALESCE('Table ' || v_table_number, v_order.order_number),
        v_order.order_number || ' is plated and ready for service.',
        jsonb_build_object(
          'order_id', v_order.id,
          'order_number', v_order.order_number,
          'table_id', v_order.table_id,
          'table_number', v_table_number
        )
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ticket_id', p_ticket_id,
    'ticket_status', p_next_status,
    'order_id', v_order.id,
    'order_status', v_new_order_status
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Item-Level Status Update (Mark Single Dish Ready on Multi-Item Ticket)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.advance_kitchen_ticket_item_status(
  p_ticket_item_id UUID,
  p_next_status public.ticket_status,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_ticket RECORD;
  v_has_access BOOLEAN;
  v_all_items_ready BOOLEAN;
BEGIN
  SELECT * INTO v_item
  FROM public.kitchen_ticket_items
  WHERE id = p_ticket_item_id
  FOR UPDATE;

  IF v_item IS NULL THEN
    RAISE EXCEPTION 'Kitchen ticket item not found: %', p_ticket_item_id;
  END IF;

  SELECT * INTO v_ticket
  FROM public.kitchen_tickets
  WHERE id = v_item.ticket_id
  FOR UPDATE;

  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.role_permissions rp ON rp.role_id = m.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE m.tenant_id = v_ticket.tenant_id
      AND m.user_id = p_actor_user_id
      AND m.status = 'active'
      AND (m.all_branches = TRUE OR v_ticket.branch_id = ANY(m.allowed_branch_ids))
      AND (
        p.code = 'kitchen:manage_all'
        OR (p.code = 'kitchen:operate' AND v_ticket.station_type = ANY(m.allowed_station_types))
      )
  ) INTO v_has_access;

  IF NOT v_has_access THEN
    RAISE EXCEPTION 'Access denied for kitchen station %.', v_ticket.station_type;
  END IF;

  UPDATE public.kitchen_ticket_items
  SET status = p_next_status,
      ready_at = CASE WHEN p_next_status = 'ready' AND ready_at IS NULL THEN NOW() ELSE ready_at END
  WHERE id = p_ticket_item_id;

  UPDATE public.order_items
  SET item_status = CASE p_next_status
    WHEN 'preparing' THEN 'preparing'::public.order_status
    WHEN 'ready' THEN 'ready'::public.order_status
    ELSE item_status
  END
  WHERE id = v_item.order_item_id;

  -- Check if all items on this ticket are now ready
  SELECT BOOL_AND(status IN ('ready', 'completed'))
  INTO v_all_items_ready
  FROM public.kitchen_ticket_items
  WHERE ticket_id = v_ticket.id
    AND status <> 'cancelled';

  IF v_all_items_ready THEN
    RETURN public.advance_kitchen_ticket_status(v_ticket.id, 'ready', p_actor_user_id);
  ELSIF p_next_status = 'preparing' AND v_ticket.status IN ('pending', 'accepted') THEN
    RETURN public.advance_kitchen_ticket_status(v_ticket.id, 'preparing', p_actor_user_id);
  END IF;

  RETURN jsonb_build_object(
    'ticket_id', v_ticket.id,
    'ticket_status', v_ticket.status,
    'item_id', p_ticket_item_id,
    'item_status', p_next_status
  );
END;
$$;-- ============================================================================
-- MIGRATION 008: POS Orders, Table Merge/Transfer, Split Billing, Refunds & Drawer
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Cash Drawer & Cashier Shift Reconciliation Table
-- ----------------------------------------------------------------------------
CREATE TABLE public.pos_drawer_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  cashier_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opening_float_paise BIGINT NOT NULL DEFAULT 0 CHECK (opening_float_paise >= 0),
  cash_sales_paise BIGINT NOT NULL DEFAULT 0 CHECK (cash_sales_paise >= 0),
  cash_refunds_paise BIGINT NOT NULL DEFAULT 0 CHECK (cash_refunds_paise >= 0),
  expected_cash_paise BIGINT NOT NULL DEFAULT 0,
  counted_cash_paise BIGINT,
  variance_paise BIGINT,
  closing_notes TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  CONSTRAINT fk_drawer_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_pos_drawer_shifts_branch ON public.pos_drawer_shifts(branch_id, status, opened_at DESC);

ALTER TABLE public.pos_drawer_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pos_drawer_shifts_branch" ON public.pos_drawer_shifts
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id));

-- ----------------------------------------------------------------------------
-- 2. Atomic POS Order Submission (Dine-in, Takeaway, Delivery)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_pos_order(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_actor_user_id UUID,
  p_idempotency_key TEXT,
  p_channel public.order_channel,
  p_table_id UUID DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_discount_paise BIGINT DEFAULT 0,
  p_is_priority BOOLEAN DEFAULT FALSE,
  p_special_notes TEXT DEFAULT NULL,
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_name TEXT DEFAULT NULL,
  p_delivery_address JSONB DEFAULT NULL,
  p_delivery_fee_paise BIGINT DEFAULT 0,
  p_is_cod BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_settings RECORD;
  v_session_id UUID := NULL;
  v_table_label TEXT := 'Takeaway';
  v_order_id UUID;
  v_order_number TEXT;
  v_customer_id UUID := NULL;
  v_seq BIGINT;
  v_subtotal_paise BIGINT := 0;
  v_tax_total_paise BIGINT := 0;
  v_service_charge_paise BIGINT := 0;
  v_effective_discount_paise BIGINT := GREATEST(0, COALESCE(p_discount_paise, 0));
  v_delivery_fee BIGINT := CASE WHEN p_channel = 'delivery' THEN GREATEST(0, COALESCE(p_delivery_fee_paise, 0)) ELSE 0 END;
  v_grand_total_paise BIGINT := 0;
  v_item JSONB;
  v_menu_item RECORD;
  v_variant RECORD;
  v_mod_option RECORD;
  v_mod_opt_id TEXT;
  v_qty INTEGER;
  v_unit_price_paise BIGINT;
  v_modifiers_paise BIGINT;
  v_line_subtotal_paise BIGINT;
  v_line_tax_paise BIGINT;
  v_line_total_paise BIGINT;
  v_order_item_id UUID;
  v_station RECORD;
  v_ticket_id UUID;
  v_ticket_number TEXT;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'POS order must include at least one item.';
  END IF;

  -- Idempotency check (protects offline POS sync replays)
  SELECT id, order_number, status, total_paise, table_session_id
  INTO v_existing
  FROM public.orders
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'status', v_existing.status,
      'total_paise', v_existing.total_paise,
      'table_session_id', v_existing.table_session_id,
      'deduplicated', TRUE
    );
  END IF;

  SELECT * INTO v_settings
  FROM public.restaurant_settings
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id;

  -- Resolve Table Session for Dine-In
  IF p_channel = 'pos_dine_in' THEN
    IF p_table_id IS NULL THEN
      RAISE EXCEPTION 'Table selection is required for dine-in orders.';
    END IF;

    SELECT 'Table ' || table_number INTO v_table_label
    FROM public.restaurant_tables
    WHERE id = p_table_id
      AND tenant_id = p_tenant_id
      AND branch_id = p_branch_id
      AND is_active = TRUE;

    IF v_table_label IS NULL THEN
      RAISE EXCEPTION 'Selected table does not exist or is inactive.';
    END IF;

    SELECT id INTO v_session_id
    FROM public.table_sessions
    WHERE tenant_id = p_tenant_id
      AND branch_id = p_branch_id
      AND table_id = p_table_id
      AND status IN ('open', 'bill_requested')
    ORDER BY opened_at DESC
    LIMIT 1;

    IF v_session_id IS NULL THEN
      INSERT INTO public.table_sessions (
        tenant_id, branch_id, table_id, assigned_waiter_id, session_token_hash, status
      )
      VALUES (
        p_tenant_id,
        p_branch_id,
        p_table_id,
        p_actor_user_id,
        encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'),
        'open'
      )
      RETURNING id INTO v_session_id;
    END IF;

    UPDATE public.restaurant_tables
    SET status = 'occupied'
    WHERE id = p_table_id
      AND status = 'available';
  ELSIF p_channel = 'delivery' THEN
    v_table_label := 'Delivery';
  END IF;

  -- Optional Customer Link
  IF NULLIF(TRIM(COALESCE(p_customer_phone, '')), '') IS NOT NULL THEN
    INSERT INTO public.customers (tenant_id, full_name, phone, referral_code)
    VALUES (
      p_tenant_id,
      COALESCE(NULLIF(TRIM(p_customer_name), ''), 'POS Guest'),
      TRIM(p_customer_phone),
      UPPER(SUBSTRING(encode(gen_random_bytes(5), 'hex') FROM 1 FOR 8))
    )
    ON CONFLICT (tenant_id, phone) DO UPDATE
      SET full_name = COALESCE(NULLIF(TRIM(p_customer_name), ''), public.customers.full_name)
    RETURNING id INTO v_customer_id;

    INSERT INTO public.loyalty_accounts (tenant_id, customer_id)
    VALUES (p_tenant_id, v_customer_id)
    ON CONFLICT (customer_id) DO NOTHING;
  END IF;

  SELECT COUNT(*) + 1 INTO v_seq
  FROM public.orders
  WHERE branch_id = p_branch_id;

  v_order_number := 'POS-' || TO_CHAR(NOW(), 'YYMMDD') || '-' || LPAD(v_seq::text, 4, '0');

  INSERT INTO public.orders (
    tenant_id,
    branch_id,
    order_number,
    idempotency_key,
    channel,
    table_session_id,
    table_id,
    customer_id,
    placed_by_user_id,
    status,
    payment_status,
    is_priority,
    special_notes,
    subtotal_paise,
    discount_paise,
    delivery_fee_paise,
    tax_paise,
    total_paise,
    accepted_at
  )
  VALUES (
    p_tenant_id,
    p_branch_id,
    v_order_number,
    p_idempotency_key,
    p_channel,
    v_session_id,
    p_table_id,
    v_customer_id,
    p_actor_user_id,
    'accepted',
    'unpaid',
    COALESCE(p_is_priority, FALSE),
    NULLIF(TRIM(COALESCE(p_special_notes, '')), ''),
    0,
    v_effective_discount_paise,
    v_delivery_fee,
    0,
    0,
    NOW()
  )
  RETURNING id INTO v_order_id;

  -- Validate & price items server-side
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_qty <= 0 OR v_qty > 100 THEN
      RAISE EXCEPTION 'Invalid POS item quantity: %', v_qty;
    END IF;

    SELECT * INTO v_menu_item
    FROM public.menu_items
    WHERE id = (v_item->>'menuItemId')::uuid
      AND tenant_id = p_tenant_id
      AND is_available = TRUE;

    IF v_menu_item IS NULL THEN
      RAISE EXCEPTION 'Selected menu item is unavailable.';
    END IF;

    v_unit_price_paise := v_menu_item.base_price_paise;
    v_variant := NULL;

    IF NULLIF(COALESCE(v_item->>'variantId', ''), '') IS NOT NULL THEN
      SELECT * INTO v_variant
      FROM public.menu_variants
      WHERE id = (v_item->>'variantId')::uuid
        AND tenant_id = p_tenant_id
        AND menu_item_id = v_menu_item.id;

      IF v_variant IS NOT NULL THEN
        v_unit_price_paise := v_variant.price_paise;
      END IF;
    END IF;

    v_modifiers_paise := 0;
    IF v_item ? 'modifierOptionIds' AND jsonb_typeof(v_item->'modifierOptionIds') = 'array' THEN
      FOR v_mod_opt_id IN SELECT jsonb_array_elements_text(v_item->'modifierOptionIds')
      LOOP
        SELECT mo.*, m.name_en AS modifier_group_name
        INTO v_mod_option
        FROM public.modifier_options mo
        JOIN public.modifiers m ON m.id = mo.modifier_id
        WHERE mo.id = v_mod_opt_id::uuid
          AND mo.tenant_id = p_tenant_id;

        IF v_mod_option IS NOT NULL THEN
          v_modifiers_paise := v_modifiers_paise + v_mod_option.price_delta_paise;
        END IF;
      END LOOP;
    END IF;

    v_line_subtotal_paise := (v_unit_price_paise + v_modifiers_paise) * v_qty;
    v_line_tax_paise := ROUND((v_line_subtotal_paise * v_menu_item.tax_rate_bps)::numeric / 10000)::bigint;
    v_line_total_paise := v_line_subtotal_paise + v_line_tax_paise;

    INSERT INTO public.order_items (
      tenant_id, branch_id, order_id, menu_item_id, variant_id,
      item_name_snapshot, variant_name_snapshot, kitchen_station,
      quantity, unit_price_paise, modifiers_total_paise,
      tax_rate_bps, tax_amount_paise, line_total_paise,
      special_instructions, item_status
    )
    VALUES (
      p_tenant_id, p_branch_id, v_order_id, v_menu_item.id,
      CASE WHEN v_variant IS NOT NULL THEN v_variant.id ELSE NULL END,
      v_menu_item.name_en,
      CASE WHEN v_variant IS NOT NULL THEN v_variant.name_en ELSE NULL END,
      v_menu_item.kitchen_station,
      v_qty, v_unit_price_paise, v_modifiers_paise,
      v_menu_item.tax_rate_bps, v_line_tax_paise, v_line_total_paise,
      NULLIF(TRIM(COALESCE(v_item->>'specialInstructions', '')), ''),
      'accepted'
    )
    RETURNING id INTO v_order_item_id;

    v_subtotal_paise := v_subtotal_paise + v_line_subtotal_paise;
    v_tax_total_paise := v_tax_total_paise + v_line_tax_paise;
  END LOOP;

  v_effective_discount_paise := LEAST(v_effective_discount_paise, v_subtotal_paise);
  v_service_charge_paise := CASE
    WHEN p_channel = 'pos_dine_in' THEN ROUND((v_subtotal_paise * COALESCE(v_settings.service_charge_bps, 0))::numeric / 10000)::bigint
    ELSE 0
  END;
  v_grand_total_paise := GREATEST(
    0,
    v_subtotal_paise - v_effective_discount_paise + v_service_charge_paise + v_delivery_fee + v_tax_total_paise
  );

  UPDATE public.orders
  SET subtotal_paise = v_subtotal_paise,
      discount_paise = v_effective_discount_paise,
      service_charge_paise = v_service_charge_paise,
      tax_paise = v_tax_total_paise,
      total_paise = v_grand_total_paise
  WHERE id = v_order_id;

  -- Create Delivery Order record if channel = delivery
  IF p_channel = 'delivery' THEN
    INSERT INTO public.delivery_orders (
      tenant_id, branch_id, order_id, delivery_address_snapshot,
      delivery_fee_paise, is_cod, status
    )
    VALUES (
      p_tenant_id,
      p_branch_id,
      v_order_id,
      COALESCE(p_delivery_address, '{"address_line1": "Counter Delivery"}'::jsonb),
      v_delivery_fee,
      COALESCE(p_is_cod, FALSE),
      'pending_assignment'
    );
  END IF;

  -- Route to Kitchen Stations immediately
  FOR v_station IN
    SELECT DISTINCT oi.kitchen_station, ks.id AS station_id
    FROM public.order_items oi
    JOIN public.kitchen_stations ks
      ON ks.branch_id = p_branch_id
     AND ks.station_type = oi.kitchen_station
    WHERE oi.order_id = v_order_id
  LOOP
    v_ticket_number := v_order_number || '-' || UPPER(SUBSTRING(v_station.kitchen_station::text FROM 1 FOR 3));

    INSERT INTO public.kitchen_tickets (
      tenant_id, branch_id, order_id, station_id, station_type,
      ticket_number, table_label, status, is_priority, accepted_at
    )
    VALUES (
      p_tenant_id, p_branch_id, v_order_id, v_station.station_id, v_station.kitchen_station,
      v_ticket_number, v_table_label, 'accepted', COALESCE(p_is_priority, FALSE), NOW()
    )
    RETURNING id INTO v_ticket_id;

    INSERT INTO public.kitchen_ticket_items (
      tenant_id, branch_id, ticket_id, order_item_id,
      item_name_snapshot, variant_name_snapshot, special_instructions, quantity, status
    )
    SELECT
      p_tenant_id, p_branch_id, v_ticket_id, oi.id,
      oi.item_name_snapshot, oi.variant_name_snapshot, oi.special_instructions, oi.quantity, 'accepted'
    FROM public.order_items oi
    WHERE oi.order_id = v_order_id
      AND oi.kitchen_station = v_station.kitchen_station;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', 'accepted',
    'total_paise', v_grand_total_paise,
    'table_session_id', v_session_id,
    'deduplicated', FALSE
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Merge or Transfer Tables RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_or_transfer_tables(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_source_table_id UUID,
  p_target_table_id UUID,
  p_mode TEXT,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_session RECORD;
  v_target_session RECORD;
  v_target_table_num TEXT;
BEGIN
  IF p_source_table_id = p_target_table_id THEN
    RAISE EXCEPTION 'Source and target tables must be different.';
  END IF;

  IF p_mode NOT IN ('transfer', 'merge') THEN
    RAISE EXCEPTION 'Mode must be transfer or merge.';
  END IF;

  SELECT table_number INTO v_target_table_num
  FROM public.restaurant_tables
  WHERE id = p_target_table_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND is_active = TRUE;

  IF v_target_table_num IS NULL THEN
    RAISE EXCEPTION 'Target table not found.';
  END IF;

  SELECT * INTO v_source_session
  FROM public.table_sessions
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND table_id = p_source_table_id
    AND status IN ('open', 'bill_requested')
  ORDER BY opened_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_source_session IS NULL THEN
    RAISE EXCEPTION 'Source table has no active dining session.';
  END IF;

  SELECT * INTO v_target_session
  FROM public.table_sessions
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND table_id = p_target_table_id
    AND status IN ('open', 'bill_requested')
  ORDER BY opened_at DESC
  LIMIT 1
  FOR UPDATE;

  IF p_mode = 'transfer' THEN
    IF v_target_session IS NOT NULL THEN
      RAISE EXCEPTION 'Target table is already occupied. Use merge mode instead.';
    END IF;

    UPDATE public.table_sessions
    SET table_id = p_target_table_id
    WHERE id = v_source_session.id;

    UPDATE public.orders
    SET table_id = p_target_table_id
    WHERE table_session_id = v_source_session.id;

    UPDATE public.restaurant_tables SET status = 'available' WHERE id = p_source_table_id;
    UPDATE public.restaurant_tables SET status = 'occupied' WHERE id = p_target_table_id;
  ELSE
    -- Merge source session orders into target session
    IF v_target_session IS NULL THEN
      RAISE EXCEPTION 'Target table must have an active session to merge into.';
    END IF;

    UPDATE public.orders
    SET table_session_id = v_target_session.id,
        table_id = p_target_table_id
    WHERE table_session_id = v_source_session.id;

    UPDATE public.table_sessions
    SET status = 'closed',
        closed_at = NOW()
    WHERE id = v_source_session.id;

    UPDATE public.restaurant_tables SET status = 'available' WHERE id = p_source_table_id;
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    p_tenant_id, p_branch_id, p_actor_user_id, 'table.' || p_mode, 'restaurant_table', p_target_table_id::text,
    jsonb_build_object('source_table_id', p_source_table_id, 'target_table_number', v_target_table_num)
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'mode', p_mode,
    'target_table_id', p_target_table_id,
    'target_table_number', v_target_table_num
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Generate GST-Compliant Invoice from Table Session or Standalone Order
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_session_invoice(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_cashier_user_id UUID,
  p_table_session_id UUID DEFAULT NULL,
  p_order_id UUID DEFAULT NULL,
  p_extra_discount_paise BIGINT DEFAULT 0,
  p_tip_paise BIGINT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings RECORD;
  v_existing_invoice RECORD;
  v_invoice_id UUID;
  v_invoice_number TEXT;
  v_seq BIGINT;
  v_subtotal BIGINT := 0;
  v_order_discounts BIGINT := 0;
  v_service_charge BIGINT := 0;
  v_total_tax BIGINT := 0;
  v_cgst BIGINT := 0;
  v_sgst BIGINT := 0;
  v_total_discount BIGINT := 0;
  v_grand_total BIGINT := 0;
BEGIN
  IF p_table_session_id IS NULL AND p_order_id IS NULL THEN
    RAISE EXCEPTION 'Either table_session_id or order_id must be provided.';
  END IF;

  -- Return open unpaid invoice if already generated for this session/order
  SELECT * INTO v_existing_invoice
  FROM public.invoices
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND (
      (p_table_session_id IS NOT NULL AND table_session_id = p_table_session_id)
      OR (p_order_id IS NOT NULL AND order_id = p_order_id)
    )
    AND payment_status IN ('unpaid', 'partially_paid')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_existing_invoice IS NOT NULL THEN
    RETURN jsonb_build_object(
      'invoice_id', v_existing_invoice.id,
      'invoice_number', v_existing_invoice.invoice_number,
      'grand_total_paise', v_existing_invoice.grand_total_paise,
      'amount_paid_paise', v_existing_invoice.amount_paid_paise,
      'payment_status', v_existing_invoice.payment_status
    );
  END IF;

  SELECT * INTO v_settings
  FROM public.restaurant_settings
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id;

  SELECT
    COALESCE(SUM(subtotal_paise), 0),
    COALESCE(SUM(discount_paise), 0),
    COALESCE(SUM(service_charge_paise), 0),
    COALESCE(SUM(tax_paise), 0)
  INTO v_subtotal, v_order_discounts, v_service_charge, v_total_tax
  FROM public.orders
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND status <> 'cancelled'
    AND (
      (p_table_session_id IS NOT NULL AND table_session_id = p_table_session_id)
      OR (p_order_id IS NOT NULL AND id = p_order_id)
    );

  IF v_subtotal = 0 THEN
    RAISE EXCEPTION 'No billable items found for invoice generation.';
  END IF;

  v_total_discount := LEAST(v_subtotal, v_order_discounts + GREATEST(0, COALESCE(p_extra_discount_paise, 0)));
  v_cgst := FLOOR(v_total_tax / 2);
  v_sgst := v_total_tax - v_cgst;
  v_grand_total := GREATEST(
    0,
    v_subtotal - v_total_discount + v_service_charge + v_cgst + v_sgst + GREATEST(0, COALESCE(p_tip_paise, 0))
  );

  SELECT COUNT(*) + 1 INTO v_seq
  FROM public.invoices
  WHERE branch_id = p_branch_id;

  v_invoice_number := COALESCE(v_settings.invoice_prefix, 'INV') || '-' || TO_CHAR(NOW(), 'YYMM') || '-' || LPAD(v_seq::text, 5, '0');

  INSERT INTO public.invoices (
    tenant_id, branch_id, invoice_number, table_session_id, order_id, cashier_user_id,
    subtotal_paise, discount_paise, service_charge_paise,
    cgst_paise, sgst_paise, tip_paise, grand_total_paise, amount_paid_paise, payment_status
  )
  VALUES (
    p_tenant_id, p_branch_id, v_invoice_number, p_table_session_id, p_order_id, p_cashier_user_id,
    v_subtotal, v_total_discount, v_service_charge,
    v_cgst, v_sgst, GREATEST(0, COALESCE(p_tip_paise, 0)), v_grand_total, 0, 'unpaid'
  )
  RETURNING id INTO v_invoice_id;

  INSERT INTO public.invoice_items (
    tenant_id, branch_id, invoice_id, order_item_id, description,
    quantity, unit_price_paise, tax_rate_bps, tax_amount_paise, total_paise
  )
  SELECT
    p_tenant_id,
    p_branch_id,
    v_invoice_id,
    oi.id,
    oi.item_name_snapshot || COALESCE(' (' || oi.variant_name_snapshot || ')', ''),
    oi.quantity,
    oi.unit_price_paise + oi.modifiers_total_paise,
    oi.tax_rate_bps,
    oi.tax_amount_paise,
    oi.line_total_paise
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE o.tenant_id = p_tenant_id
    AND o.branch_id = p_branch_id
    AND o.status <> 'cancelled'
    AND (
      (p_table_session_id IS NOT NULL AND o.table_session_id = p_table_session_id)
      OR (p_order_id IS NOT NULL AND o.id = p_order_id)
    );

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'grand_total_paise', v_grand_total,
    'amount_paid_paise', 0,
    'payment_status', 'unpaid'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Idempotent Split / Partial / Full Payment Capture & Table Session Release
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_invoice_payment(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_invoice_id UUID,
  p_idempotency_key TEXT,
  p_method public.payment_method,
  p_amount_paise BIGINT,
  p_tendered_paise BIGINT DEFAULT NULL,
  p_gateway_order_id TEXT DEFAULT NULL,
  p_gateway_payment_id TEXT DEFAULT NULL,
  p_gateway_signature TEXT DEFAULT NULL,
  p_processed_by_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice RECORD;
  v_existing_tx RECORD;
  v_payment_id UUID;
  v_change_paise BIGINT := 0;
  v_new_paid_paise BIGINT;
  v_new_status public.payment_status;
  v_table_id UUID;
BEGIN
  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_invoice IS NULL THEN
    RAISE EXCEPTION 'Invoice not found.';
  END IF;

  -- Idempotency check (guards duplicate Razorpay webhooks and offline POS retries)
  SELECT * INTO v_existing_tx
  FROM public.payments
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_tx IS NOT NULL THEN
    RETURN jsonb_build_object(
      'payment_id', v_existing_tx.id,
      'invoice_id', v_invoice.id,
      'payment_status', v_invoice.payment_status,
      'amount_paid_paise', v_invoice.amount_paid_paise,
      'remaining_paise', GREATEST(0, v_invoice.grand_total_paise - v_invoice.amount_paid_paise),
      'deduplicated', TRUE
    );
  END IF;

  IF p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  IF p_method = 'cash' AND p_tendered_paise IS NOT NULL AND p_tendered_paise > p_amount_paise THEN
    v_change_paise := p_tendered_paise - p_amount_paise;
  END IF;

  INSERT INTO public.payments (
    tenant_id, branch_id, invoice_id, idempotency_key, method,
    amount_paise, tendered_paise, change_returned_paise, status,
    gateway_order_id, gateway_payment_id, gateway_signature,
    processed_by_user_id, paid_at
  )
  VALUES (
    p_tenant_id, p_branch_id, p_invoice_id, p_idempotency_key, p_method,
    p_amount_paise, p_tendered_paise, v_change_paise, 'captured',
    p_gateway_order_id, p_gateway_payment_id, p_gateway_signature,
    p_processed_by_user_id, NOW()
  )
  RETURNING id INTO v_payment_id;

  v_new_paid_paise := v_invoice.amount_paid_paise + p_amount_paise;
  v_new_status := CASE
    WHEN v_new_paid_paise >= v_invoice.grand_total_paise THEN 'paid'::public.payment_status
    ELSE 'partially_paid'::public.payment_status
  END;

  UPDATE public.invoices
  SET amount_paid_paise = v_new_paid_paise,
      payment_status = v_new_status
  WHERE id = p_invoice_id;

  -- Update underlying orders payment_status independently of kitchen status
  UPDATE public.orders
  SET payment_status = v_new_status
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND (
      (v_invoice.table_session_id IS NOT NULL AND table_session_id = v_invoice.table_session_id)
      OR (v_invoice.order_id IS NOT NULL AND id = v_invoice.order_id)
    );

  -- Update open cash drawer shift if cash tender
  IF p_method = 'cash' THEN
    UPDATE public.pos_drawer_shifts
    SET cash_sales_paise = cash_sales_paise + p_amount_paise,
        expected_cash_paise = expected_cash_paise + p_amount_paise
    WHERE tenant_id = p_tenant_id
      AND branch_id = p_branch_id
      AND status = 'open';
  END IF;

  -- When invoice is fully paid, close the table session and release the table
  IF v_new_status = 'paid' AND v_invoice.table_session_id IS NOT NULL THEN
    UPDATE public.table_sessions
    SET status = 'closed',
        closed_at = NOW()
    WHERE id = v_invoice.table_session_id
    RETURNING table_id INTO v_table_id;

    IF v_table_id IS NOT NULL THEN
      UPDATE public.restaurant_tables
      SET status = 'available'
      WHERE id = v_table_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'invoice_id', v_invoice.id,
    'payment_status', v_new_status,
    'amount_paid_paise', v_new_paid_paise,
    'remaining_paise', GREATEST(0, v_invoice.grand_total_paise - v_new_paid_paise),
    'change_returned_paise', v_change_paise,
    'deduplicated', FALSE
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Refund Processing RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_payment_refund(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_payment_id UUID,
  p_idempotency_key TEXT,
  p_amount_paise BIGINT,
  p_reason TEXT,
  p_approved_by_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment RECORD;
  v_invoice RECORD;
  v_refund_id UUID;
  v_already_refunded BIGINT;
  v_new_invoice_status public.payment_status;
BEGIN
  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_payment IS NULL OR v_payment.status <> 'captured' THEN
    RAISE EXCEPTION 'Captured payment not found for refund.';
  END IF;

  SELECT COALESCE(SUM(amount_paise), 0) INTO v_already_refunded
  FROM public.refunds
  WHERE payment_id = p_payment_id
    AND status = 'refunded';

  IF (v_already_refunded + p_amount_paise) > v_payment.amount_paise THEN
    RAISE EXCEPTION 'Refund amount exceeds captured payment balance.';
  END IF;

  INSERT INTO public.refunds (
    tenant_id, branch_id, payment_id, idempotency_key,
    amount_paise, reason, status, approved_by_user_id
  )
  VALUES (
    p_tenant_id, p_branch_id, p_payment_id, p_idempotency_key,
    p_amount_paise, p_reason, 'refunded', p_approved_by_user_id
  )
  ON CONFLICT (tenant_id, branch_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_refund_id;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = v_payment.invoice_id
  FOR UPDATE;

  v_new_invoice_status := CASE
    WHEN (v_already_refunded + p_amount_paise) >= v_invoice.amount_paid_paise THEN 'refunded'::public.payment_status
    ELSE 'partially_refunded'::public.payment_status
  END;

  UPDATE public.invoices
  SET payment_status = v_new_invoice_status
  WHERE id = v_invoice.id;

  IF v_payment.method = 'cash' THEN
    UPDATE public.pos_drawer_shifts
    SET cash_refunds_paise = cash_refunds_paise + p_amount_paise,
        expected_cash_paise = expected_cash_paise - p_amount_paise
    WHERE tenant_id = p_tenant_id
      AND branch_id = p_branch_id
      AND status = 'open';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    p_tenant_id, p_branch_id, p_approved_by_user_id, 'payment.refunded', 'payment', p_payment_id::text,
    jsonb_build_object('refund_id', v_refund_id, 'amount_paise', p_amount_paise, 'reason', p_reason)
  );

  RETURN jsonb_build_object(
    'refund_id', v_refund_id,
    'invoice_payment_status', v_new_invoice_status
  );
END;
$$;-- ============================================================================
-- MIGRATION 009: Inventory Ledger View, Recipe Deduction, GRN & Stock Adjustments
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Real-Time Stock Balance & Valuation View (Derived from Stock Ledger)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.inventory_stock_balances
WITH (security_invoker = TRUE)
AS
SELECT
  ii.id,
  ii.tenant_id,
  ii.branch_id,
  ii.sku,
  ii.name,
  ii.category,
  ii.base_unit,
  ii.purchase_unit,
  ii.unit_conversion_factor,
  ii.reorder_level_base_qty,
  ii.weighted_avg_cost_paise,
  ii.is_perishable,
  ii.is_active,
  COALESCE(SUM(sm.quantity_delta_base), 0)::NUMERIC(14, 3) AS current_base_qty,
  ROUND(COALESCE(SUM(sm.quantity_delta_base), 0) * ii.weighted_avg_cost_paise)::BIGINT AS valuation_paise,
  (COALESCE(SUM(sm.quantity_delta_base), 0) <= ii.reorder_level_base_qty) AS is_low_stock,
  MIN(sm.expires_at) FILTER (WHERE sm.expires_at IS NOT NULL AND sm.quantity_delta_base > 0) AS nearest_expiry_date
FROM public.inventory_items ii
LEFT JOIN public.stock_movements sm
  ON sm.inventory_item_id = ii.id
 AND sm.branch_id = ii.branch_id
GROUP BY ii.id;

-- ----------------------------------------------------------------------------
-- 2. Idempotent Recipe Explosion & Order Stock Deduction RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.deduct_order_inventory(
  p_order_id UUID,
  p_actor_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_line RECORD;
  v_req_qty NUMERIC(14, 3);
  v_idemp_key TEXT;
  v_inserted_count INTEGER := 0;
  v_new_balance NUMERIC(14, 3);
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'Order not found for inventory deduction: %', p_order_id;
  END IF;

  IF v_order.status = 'cancelled' THEN
    RETURN jsonb_build_object('order_id', p_order_id, 'movements_created', 0, 'skipped', TRUE);
  END IF;

  -- Explode each order item through matching variant or base recipe
  FOR v_line IN
    SELECT
      oi.id AS order_item_id,
      oi.quantity AS sold_qty,
      r.id AS recipe_id,
      r.yield_portions,
      ri.id AS recipe_ingredient_id,
      ri.inventory_item_id,
      ri.quantity_base_required,
      ri.wastage_factor_bps,
      ii.name AS ingredient_name,
      ii.base_unit,
      ii.reorder_level_base_qty,
      ii.weighted_avg_cost_paise
    FROM public.order_items oi
    JOIN LATERAL (
      SELECT r_inner.*
      FROM public.recipes r_inner
      WHERE r_inner.tenant_id = v_order.tenant_id
        AND r_inner.menu_item_id = oi.menu_item_id
        AND (r_inner.variant_id = oi.variant_id OR r_inner.variant_id IS NULL)
      ORDER BY (r_inner.variant_id IS NOT NULL) DESC
      LIMIT 1
    ) r ON TRUE
    JOIN public.recipe_ingredients ri
      ON ri.recipe_id = r.id
     AND ri.branch_id = v_order.branch_id
    JOIN public.inventory_items ii
      ON ii.id = ri.inventory_item_id
     AND ii.branch_id = v_order.branch_id
    WHERE oi.order_id = p_order_id
  LOOP
    -- Required base qty = (quantity_base_required / yield_portions) * sold_qty * (1 + wastage_bps/10000)
    v_req_qty := ROUND(
      (v_line.quantity_base_required / v_line.yield_portions)
      * v_line.sold_qty
      * (1 + (v_line.wastage_factor_bps::numeric / 10000)),
      3
    );

    IF v_req_qty <= 0 THEN
      CONTINUE;
    END IF;

    v_idemp_key := 'order-consume:' || p_order_id::text || ':' || v_line.order_item_id::text || ':' || v_line.recipe_ingredient_id::text;

    INSERT INTO public.stock_movements (
      tenant_id,
      branch_id,
      inventory_item_id,
      idempotency_key,
      movement_type,
      quantity_delta_base,
      unit_cost_paise,
      reference_type,
      reference_id,
      notes,
      created_by_user_id
    )
    VALUES (
      v_order.tenant_id,
      v_order.branch_id,
      v_line.inventory_item_id,
      v_idemp_key,
      'order_consumption',
      -v_req_qty,
      v_line.weighted_avg_cost_paise,
      'order',
      p_order_id,
      'Auto-deducted for order ' || v_order.order_number,
      p_actor_user_id
    )
    ON CONFLICT (tenant_id, branch_id, idempotency_key) DO NOTHING;

    IF FOUND THEN
      v_inserted_count := v_inserted_count + 1;

      -- Evaluate low-stock threshold after deduction
      SELECT COALESCE(SUM(quantity_delta_base), 0) INTO v_new_balance
      FROM public.stock_movements
      WHERE branch_id = v_order.branch_id
        AND inventory_item_id = v_line.inventory_item_id;

      IF v_new_balance <= v_line.reorder_level_base_qty THEN
        INSERT INTO public.notifications (
          tenant_id, branch_id, notification_type, title, body, payload
        )
        VALUES (
          v_order.tenant_id,
          v_order.branch_id,
          'low_stock_alert',
          'Low Stock Alert • ' || v_line.ingredient_name,
          v_line.ingredient_name || ' is at ' || v_new_balance::text || ' ' || v_line.base_unit || ' (Reorder level: ' || v_line.reorder_level_base_qty::text || ').',
          jsonb_build_object(
            'inventory_item_id', v_line.inventory_item_id,
            'current_base_qty', v_new_balance,
            'reorder_level_base_qty', v_line.reorder_level_base_qty
          )
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'movements_created', v_inserted_count,
    'skipped', FALSE
  );
END;
$$;

-- Trigger: Automatically deduct recipe stock when order is accepted/completed
CREATE OR REPLACE FUNCTION public.trg_fn_orders_deduct_inventory()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('accepted', 'preparing', 'ready', 'served', 'completed')
     AND (TG_OP = 'INSERT' OR OLD.status = 'placed') THEN
    PERFORM public.deduct_order_inventory(NEW.id, NEW.placed_by_user_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_auto_deduct_inventory ON public.orders;
CREATE TRIGGER trg_orders_auto_deduct_inventory
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_orders_deduct_inventory();

-- ----------------------------------------------------------------------------
-- 3. Goods Received Note (GRN) & Weighted Average Cost RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.receive_purchase_order_goods(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_purchase_order_id UUID,
  p_idempotency_key TEXT,
  p_receipts JSONB,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po RECORD;
  v_rec JSONB;
  v_po_item RECORD;
  v_inv_item RECORD;
  v_recv_purchase_qty NUMERIC(12, 3);
  v_recv_base_qty NUMERIC(14, 3);
  v_unit_base_cost_paise BIGINT;
  v_existing_base_qty NUMERIC(14, 3);
  v_new_weighted_cost BIGINT;
  v_all_received BOOLEAN;
BEGIN
  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_po IS NULL THEN
    RAISE EXCEPTION 'Purchase order not found.';
  END IF;

  IF v_po.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot receive goods against a cancelled purchase order.';
  END IF;

  FOR v_rec IN SELECT * FROM jsonb_array_elements(p_receipts)
  LOOP
    v_recv_purchase_qty := COALESCE((v_rec->>'receivedPurchaseQty')::numeric, 0);
    IF v_recv_purchase_qty <= 0 THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_po_item
    FROM public.purchase_order_items
    WHERE id = (v_rec->>'purchaseOrderItemId')::uuid
      AND purchase_order_id = p_purchase_order_id
    FOR UPDATE;

    IF v_po_item IS NULL THEN
      RAISE EXCEPTION 'Purchase order line item not found.';
    END IF;

    SELECT * INTO v_inv_item
    FROM public.inventory_items
    WHERE id = v_po_item.inventory_item_id
      AND branch_id = p_branch_id
    FOR UPDATE;

    v_recv_base_qty := ROUND(v_recv_purchase_qty * v_inv_item.unit_conversion_factor, 3);
    v_unit_base_cost_paise := ROUND(v_po_item.unit_price_paise::numeric / v_inv_item.unit_conversion_factor)::bigint;

    -- Compute current stock before receipt for weighted average cost
    SELECT GREATEST(0, COALESCE(SUM(quantity_delta_base), 0)) INTO v_existing_base_qty
    FROM public.stock_movements
    WHERE branch_id = p_branch_id
      AND inventory_item_id = v_inv_item.id;

    IF (v_existing_base_qty + v_recv_base_qty) > 0 THEN
      v_new_weighted_cost := ROUND(
        ((v_existing_base_qty * v_inv_item.weighted_avg_cost_paise) + (v_recv_base_qty * v_unit_base_cost_paise))
        / (v_existing_base_qty + v_recv_base_qty)
      )::bigint;
    ELSE
      v_new_weighted_cost := v_unit_base_cost_paise;
    END IF;

    INSERT INTO public.stock_movements (
      tenant_id,
      branch_id,
      inventory_item_id,
      idempotency_key,
      movement_type,
      quantity_delta_base,
      unit_cost_paise,
      batch_code,
      expires_at,
      reference_type,
      reference_id,
      notes,
      created_by_user_id
    )
    VALUES (
      p_tenant_id,
      p_branch_id,
      v_inv_item.id,
      p_idempotency_key || ':' || v_po_item.id::text,
      'purchase_receipt',
      v_recv_base_qty,
      v_unit_base_cost_paise,
      NULLIF(TRIM(COALESCE(v_rec->>'batchCode', '')), ''),
      NULLIF(TRIM(COALESCE(v_rec->>'expiresAt', '')), '')::date,
      'purchase_order',
      p_purchase_order_id,
      'GRN against ' || v_po.po_number,
      p_actor_user_id
    )
    ON CONFLICT (tenant_id, branch_id, idempotency_key) DO NOTHING;

    IF FOUND THEN
      UPDATE public.purchase_order_items
      SET received_purchase_qty = received_purchase_qty + v_recv_purchase_qty
      WHERE id = v_po_item.id;

      UPDATE public.inventory_items
      SET weighted_avg_cost_paise = v_new_weighted_cost
      WHERE id = v_inv_item.id;
    END IF;
  END LOOP;

  SELECT BOOL_AND(received_purchase_qty >= ordered_purchase_qty)
  INTO v_all_received
  FROM public.purchase_order_items
  WHERE purchase_order_id = p_purchase_order_id;

  UPDATE public.purchase_orders
  SET status = CASE WHEN COALESCE(v_all_received, FALSE) THEN 'received'::public.po_status ELSE 'partially_received'::public.po_status END,
      received_at = CASE WHEN COALESCE(v_all_received, FALSE) THEN NOW() ELSE received_at END
  WHERE id = p_purchase_order_id;

  RETURN jsonb_build_object(
    'purchase_order_id', p_purchase_order_id,
    'status', CASE WHEN COALESCE(v_all_received, FALSE) THEN 'received' ELSE 'partially_received' END
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Manual Stock Adjustment & Wastage Ledger RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_inventory_adjustment(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_inventory_item_id UUID,
  p_idempotency_key TEXT,
  p_movement_type public.stock_movement_type,
  p_quantity_delta_base NUMERIC,
  p_notes TEXT,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_movement_id UUID;
BEGIN
  IF p_movement_type NOT IN ('wastage', 'manual_adjustment') THEN
    RAISE EXCEPTION 'Adjustment RPC supports only wastage or manual_adjustment.';
  END IF;

  IF p_quantity_delta_base = 0 THEN
    RAISE EXCEPTION 'Quantity delta cannot be zero.';
  END IF;

  SELECT * INTO v_item
  FROM public.inventory_items
  WHERE id = p_inventory_item_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id;

  IF v_item IS NULL THEN
    RAISE EXCEPTION 'Inventory item not found.';
  END IF;

  INSERT INTO public.stock_movements (
    tenant_id,
    branch_id,
    inventory_item_id,
    idempotency_key,
    movement_type,
    quantity_delta_base,
    unit_cost_paise,
    notes,
    created_by_user_id
  )
  VALUES (
    p_tenant_id,
    p_branch_id,
    p_inventory_item_id,
    p_idempotency_key,
    p_movement_type,
    p_quantity_delta_base,
    v_item.weighted_avg_cost_paise,
    p_notes,
    p_actor_user_id
  )
  ON CONFLICT (tenant_id, branch_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_movement_id;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    p_tenant_id, p_branch_id, p_actor_user_id, 'inventory.' || p_movement_type::text, 'inventory_item', p_inventory_item_id::text,
    jsonb_build_object('delta_base', p_quantity_delta_base, 'notes', p_notes)
  );

  RETURN jsonb_build_object('movement_id', v_movement_id, 'ok', TRUE);
END;
$$;-- ============================================================================
-- MIGRATION 010: Coupons, Salary Records, Attendance & Idempotent Loyalty RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Promo Coupons & Birthday Offers Table
-- ----------------------------------------------------------------------------
CREATE TABLE public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID,
  code TEXT NOT NULL,
  description TEXT,
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (discount_bps BETWEEN 0 AND 10000),
  min_order_paise BIGINT NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  max_discount_paise BIGINT,
  usage_limit INTEGER,
  times_used INTEGER NOT NULL DEFAULT 0 CHECK (times_used >= 0),
  is_birthday_only BOOLEAN NOT NULL DEFAULT FALSE,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);

-- ----------------------------------------------------------------------------
-- 2. Monthly Staff Salary & Payroll Records Table
-- ----------------------------------------------------------------------------
CREATE TABLE public.salary_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  staff_profile_id UUID NOT NULL,
  salary_month DATE NOT NULL, -- First day of payroll month (YYYY-MM-01)
  days_present INTEGER NOT NULL DEFAULT 0 CHECK (days_present >= 0),
  base_salary_paise BIGINT NOT NULL CHECK (base_salary_paise >= 0),
  bonus_paise BIGINT NOT NULL DEFAULT 0 CHECK (bonus_paise >= 0),
  deductions_paise BIGINT NOT NULL DEFAULT 0 CHECK (deductions_paise >= 0),
  net_payable_paise BIGINT NOT NULL CHECK (net_payable_paise >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_profile_id, salary_month),
  CONSTRAINT fk_salary_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_salary_staff FOREIGN KEY (tenant_id, staff_profile_id)
    REFERENCES public.staff_profiles(tenant_id, id) ON DELETE CASCADE
);

-- Enable RLS
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coupons_tenant_select" ON public.coupons
  FOR SELECT TO authenticated USING (public.has_tenant_access(tenant_id));
CREATE POLICY "coupons_tenant_manage" ON public.coupons
  FOR ALL TO authenticated
  USING (public.has_permission(tenant_id, 'crm:manage'))
  WITH CHECK (public.has_permission(tenant_id, 'crm:manage'));

CREATE POLICY "salary_records_branch_select" ON public.salary_records
  FOR SELECT TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'staff:manage'));
CREATE POLICY "salary_records_branch_manage" ON public.salary_records
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'staff:manage'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'staff:manage'));

CREATE TRIGGER trg_coupons_updated_at BEFORE UPDATE ON public.coupons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_salary_records_updated_at BEFORE UPDATE ON public.salary_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Staff Attendance Clock-In / Clock-Out RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.staff_clock_in_out(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_staff_profile_id UUID,
  p_action TEXT,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_att RECORD;
  v_today DATE := CURRENT_DATE;
BEGIN
  IF p_action NOT IN ('clock_in', 'clock_out') THEN
    RAISE EXCEPTION 'Invalid attendance action: %', p_action;
  END IF;

  IF p_action = 'clock_in' THEN
    INSERT INTO public.attendance (
      tenant_id, branch_id, staff_profile_id, attendance_date, clock_in_at, status
    )
    VALUES (
      p_tenant_id, p_branch_id, p_staff_profile_id, v_today, NOW(), 'present'
    )
    ON CONFLICT (staff_profile_id, attendance_date) DO UPDATE
      SET clock_in_at = COALESCE(public.attendance.clock_in_at, NOW()),
          status = 'present'
    RETURNING * INTO v_att;
  ELSE
    UPDATE public.attendance
    SET clock_out_at = NOW()
    WHERE tenant_id = p_tenant_id
      AND staff_profile_id = p_staff_profile_id
      AND attendance_date = v_today
    RETURNING * INTO v_att;

    IF v_att IS NULL THEN
      RAISE EXCEPTION 'No active clock-in found for today.';
    END IF;
  END IF;

  INSERT INTO public.staff_activity_logs (
    tenant_id, branch_id, staff_profile_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    p_tenant_id, p_branch_id, p_staff_profile_id, p_actor_user_id,
    'attendance.' || p_action, 'attendance', v_att.id,
    jsonb_build_object('attendance_date', v_today)
  );

  RETURN jsonb_build_object(
    'attendance_id', v_att.id,
    'clock_in_at', v_att.clock_in_at,
    'clock_out_at', v_att.clock_out_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Idempotent Loyalty Points Accrual & Tier Progression RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.earn_loyalty_points_for_order(
  p_tenant_id UUID,
  p_order_id UUID,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_account RECORD;
  v_points_earned INTEGER;
  v_new_balance INTEGER;
  v_new_lifetime INTEGER;
  v_new_tier TEXT;
  v_new_spend BIGINT;
  v_new_count INTEGER;
  v_new_segment TEXT;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND tenant_id = p_tenant_id;

  IF v_order IS NULL OR v_order.customer_id IS NULL THEN
    RETURN jsonb_build_object('credited', FALSE, 'reason', 'No customer linked to order');
  END IF;

  -- 1 loyalty point per ₹10 (1000 paise) spent
  v_points_earned := FLOOR(v_order.total_paise / 1000)::integer;
  IF v_points_earned <= 0 THEN
    RETURN jsonb_build_object('credited', FALSE, 'reason', 'Order total below 10 INR minimum');
  END IF;

  INSERT INTO public.loyalty_accounts (tenant_id, customer_id)
  VALUES (p_tenant_id, v_order.customer_id)
  ON CONFLICT (customer_id) DO NOTHING;

  SELECT * INTO v_account
  FROM public.loyalty_accounts
  WHERE customer_id = v_order.customer_id
  FOR UPDATE;

  INSERT INTO public.loyalty_transactions (
    tenant_id, loyalty_account_id, order_id, idempotency_key, points_delta, reason
  )
  VALUES (
    p_tenant_id,
    v_account.id,
    p_order_id,
    p_idempotency_key,
    v_points_earned,
    'Earned on order ' || v_order.order_number
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'credited', FALSE,
      'deduplicated', TRUE,
      'points_balance', v_account.points_balance
    );
  END IF;

  v_new_balance := v_account.points_balance + v_points_earned;
  v_new_lifetime := v_account.lifetime_points_earned + v_points_earned;
  v_new_tier := CASE
    WHEN v_new_lifetime >= 5000 THEN 'platinum'
    WHEN v_new_lifetime >= 2000 THEN 'gold'
    WHEN v_new_lifetime >= 500 THEN 'silver'
    ELSE 'bronze'
  END;

  UPDATE public.loyalty_accounts
  SET points_balance = v_new_balance,
      lifetime_points_earned = v_new_lifetime,
      tier = v_new_tier
  WHERE id = v_account.id;

  UPDATE public.customers
  SET total_orders_count = total_orders_count + 1,
      lifetime_spend_paise = lifetime_spend_paise + v_order.total_paise
  WHERE id = v_order.customer_id
  RETURNING total_orders_count, lifetime_spend_paise INTO v_new_count, v_new_spend;

  v_new_segment := CASE
    WHEN v_new_spend >= 1500000 OR v_new_count >= 10 THEN 'vip'
    WHEN v_new_count >= 2 THEN 'regular'
    ELSE 'new'
  END;

  UPDATE public.customers
  SET segment = v_new_segment
  WHERE id = v_order.customer_id;

  RETURN jsonb_build_object(
    'credited', TRUE,
    'points_earned', v_points_earned,
    'points_balance', v_new_balance,
    'tier', v_new_tier,
    'segment', v_new_segment
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Idempotent Loyalty Reward Redemption RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_loyalty_reward(
  p_tenant_id UUID,
  p_customer_id UUID,
  p_reward_id UUID,
  p_idempotency_key TEXT,
  p_order_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account RECORD;
  v_reward RECORD;
  v_new_balance INTEGER;
BEGIN
  SELECT * INTO v_reward
  FROM public.loyalty_rewards
  WHERE id = p_reward_id
    AND tenant_id = p_tenant_id
    AND is_active = TRUE;

  IF v_reward IS NULL THEN
    RAISE EXCEPTION 'Loyalty reward not found or inactive.';
  END IF;

  SELECT * INTO v_account
  FROM public.loyalty_accounts
  WHERE tenant_id = p_tenant_id
    AND customer_id = p_customer_id
  FOR UPDATE;

  IF v_account IS NULL THEN
    RAISE EXCEPTION 'Customer does not have an active loyalty account.';
  END IF;

  IF v_account.points_balance < v_reward.points_required THEN
    RAISE EXCEPTION 'Insufficient loyalty points (% available, % required).',
      v_account.points_balance, v_reward.points_required;
  END IF;

  INSERT INTO public.loyalty_transactions (
    tenant_id, loyalty_account_id, order_id, idempotency_key, points_delta, reason
  )
  VALUES (
    p_tenant_id,
    v_account.id,
    p_order_id,
    p_idempotency_key,
    -v_reward.points_required,
    'Redeemed reward: ' || v_reward.name
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'redeemed', FALSE,
      'deduplicated', TRUE,
      'points_balance', v_account.points_balance
    );
  END IF;

  v_new_balance := v_account.points_balance - v_reward.points_required;

  UPDATE public.loyalty_accounts
  SET points_balance = v_new_balance
  WHERE id = v_account.id;

  RETURN jsonb_build_object(
    'redeemed', TRUE,
    'points_deducted', v_reward.points_required,
    'points_balance', v_new_balance,
    'discount_paise', v_reward.discount_paise,
    'discount_bps', v_reward.discount_bps
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Reverse Loyalty Points on Eligible Refunds RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverse_loyalty_points_on_refund(
  p_tenant_id UUID,
  p_customer_id UUID,
  p_order_id UUID,
  p_refund_amount_paise BIGINT,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_account RECORD;
  v_points_to_reverse INTEGER;
  v_actual_clawback INTEGER;
  v_new_balance INTEGER;
BEGIN
  v_points_to_reverse := FLOOR(GREATEST(0, p_refund_amount_paise) / 1000)::integer;
  IF v_points_to_reverse <= 0 THEN
    RETURN jsonb_build_object('reversed', FALSE, 'points_reversed', 0);
  END IF;

  SELECT * INTO v_account
  FROM public.loyalty_accounts
  WHERE tenant_id = p_tenant_id
    AND customer_id = p_customer_id
  FOR UPDATE;

  IF v_account IS NULL THEN
    RETURN jsonb_build_object('reversed', FALSE, 'points_reversed', 0);
  END IF;

  v_actual_clawback := LEAST(v_account.points_balance, v_points_to_reverse);
  IF v_actual_clawback <= 0 THEN
    RETURN jsonb_build_object('reversed', FALSE, 'points_reversed', 0);
  END IF;

  INSERT INTO public.loyalty_transactions (
    tenant_id, loyalty_account_id, order_id, idempotency_key, points_delta, reason
  )
  VALUES (
    p_tenant_id,
    v_account.id,
    p_order_id,
    p_idempotency_key,
    -v_actual_clawback,
    'Points reversed due to refund'
  )
  ON CONFLICT (tenant_id, idempotency_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('reversed', FALSE, 'deduplicated', TRUE);
  END IF;

  v_new_balance := GREATEST(0, v_account.points_balance - v_actual_clawback);

  UPDATE public.loyalty_accounts
  SET points_balance = v_new_balance
  WHERE id = v_account.id;

  RETURN jsonb_build_object(
    'reversed', TRUE,
    'points_reversed', v_actual_clawback,
    'points_balance', v_new_balance
  );
END;
$$;-- ============================================================================
-- MIGRATION 011: Branch Operating Expenses, Delivery Dispatch & Sales Rollup RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Branch Operating Expenses Ledger Table
-- ----------------------------------------------------------------------------
CREATE TABLE public.branch_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('ingredients', 'utilities', 'rent', 'maintenance', 'marketing', 'packaging', 'payroll', 'other')
  ),
  title TEXT NOT NULL,
  vendor_name TEXT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  recorded_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_expenses_branch FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_branch_expenses_branch_date ON public.branch_expenses(branch_id, expense_date DESC);

ALTER TABLE public.branch_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "branch_expenses_select" ON public.branch_expenses
  FOR SELECT TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'analytics:read'));

CREATE POLICY "branch_expenses_manage" ON public.branch_expenses
  FOR ALL TO authenticated
  USING (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'settings:manage'))
  WITH CHECK (public.has_branch_access(tenant_id, branch_id) AND public.has_permission(tenant_id, 'settings:manage'));

CREATE TRIGGER trg_branch_expenses_updated_at
  BEFORE UPDATE ON public.branch_expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Assign Delivery Rider / Partner RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_delivery_partner(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_delivery_order_id UUID,
  p_rider_staff_id UUID DEFAULT NULL,
  p_external_partner_name TEXT DEFAULT NULL,
  p_rider_phone TEXT DEFAULT NULL,
  p_actor_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery RECORD;
  v_assignment_id UUID;
BEGIN
  IF p_rider_staff_id IS NULL AND NULLIF(TRIM(COALESCE(p_external_partner_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Either an internal rider staff profile or external partner name is required.';
  END IF;

  SELECT * INTO v_delivery
  FROM public.delivery_orders
  WHERE id = p_delivery_order_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_delivery IS NULL THEN
    RAISE EXCEPTION 'Delivery order not found.';
  END IF;

  IF v_delivery.status IN ('delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot assign rider to a % delivery order.', v_delivery.status;
  END IF;

  INSERT INTO public.delivery_assignments (
    tenant_id,
    branch_id,
    delivery_order_id,
    rider_staff_id,
    external_partner_name,
    rider_phone
  )
  VALUES (
    p_tenant_id,
    p_branch_id,
    p_delivery_order_id,
    p_rider_staff_id,
    NULLIF(TRIM(COALESCE(p_external_partner_name, '')), ''),
    NULLIF(TRIM(COALESCE(p_rider_phone, '')), '')
  )
  RETURNING id INTO v_assignment_id;

  UPDATE public.delivery_orders
  SET status = 'assigned',
      estimated_delivery_at = COALESCE(estimated_delivery_at, NOW() + INTERVAL '35 minutes')
  WHERE id = p_delivery_order_id;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    p_tenant_id,
    p_branch_id,
    p_actor_user_id,
    'delivery.assigned',
    'delivery_order',
    p_delivery_order_id::text,
    jsonb_build_object(
      'assignment_id', v_assignment_id,
      'rider_staff_id', p_rider_staff_id,
      'external_partner', p_external_partner_name
    )
  );

  RETURN jsonb_build_object(
    'assignment_id', v_assignment_id,
    'delivery_order_id', p_delivery_order_id,
    'status', 'assigned'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Update Delivery Dispatch Status & Reconcile COD Payment RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_delivery_dispatch_status(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_delivery_order_id UUID,
  p_next_status public.delivery_status,
  p_cod_collected_paise BIGINT DEFAULT 0,
  p_actor_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery RECORD;
  v_order RECORD;
BEGIN
  SELECT * INTO v_delivery
  FROM public.delivery_orders
  WHERE id = p_delivery_order_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_delivery IS NULL THEN
    RAISE EXCEPTION 'Delivery order not found.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_delivery.order_id
  FOR UPDATE;

  UPDATE public.delivery_orders
  SET status = p_next_status,
      delivered_at = CASE WHEN p_next_status = 'delivered' THEN NOW() ELSE delivered_at END,
      cod_collected_paise = CASE
        WHEN p_next_status = 'delivered' AND is_cod THEN GREATEST(0, COALESCE(p_cod_collected_paise, v_order.total_paise))
        ELSE cod_collected_paise
      END
  WHERE id = p_delivery_order_id;

  IF p_next_status = 'delivered' THEN
    UPDATE public.delivery_assignments
    SET completed_at = NOW()
    WHERE delivery_order_id = p_delivery_order_id
      AND completed_at IS NULL;

    UPDATE public.orders
    SET status = 'completed',
        served_at = COALESCE(served_at, NOW()),
        payment_status = CASE WHEN v_delivery.is_cod THEN 'paid'::public.payment_status ELSE payment_status END
    WHERE id = v_delivery.order_id;
  ELSIF p_next_status = 'cancelled' THEN
    UPDATE public.orders
    SET status = 'cancelled',
        cancelled_at = NOW(),
        cancellation_reason = 'Delivery cancelled'
    WHERE id = v_delivery.order_id;
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id, after_state
  )
  VALUES (
    p_tenant_id,
    p_branch_id,
    p_actor_user_id,
    'delivery.status_' || p_next_status::text,
    'delivery_order',
    p_delivery_order_id::text,
    jsonb_build_object('status', p_next_status, 'cod_collected_paise', p_cod_collected_paise)
  );

  RETURN jsonb_build_object(
    'delivery_order_id', p_delivery_order_id,
    'status', p_next_status
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Daily Sales Summary Rollup RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_daily_sales_summary(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_summary_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_orders INTEGER := 0;
  v_gross_paise BIGINT := 0;
  v_discounts_paise BIGINT := 0;
  v_taxes_paise BIGINT := 0;
  v_net_paise BIGINT := 0;
  v_cash_paise BIGINT := 0;
  v_digital_paise BIGINT := 0;
  v_refunds_paise BIGINT := 0;
BEGIN
  SELECT
    COUNT(*)::integer,
    COALESCE(SUM(subtotal_paise), 0),
    COALESCE(SUM(discount_paise), 0),
    COALESCE(SUM(tax_paise), 0),
    COALESCE(SUM(total_paise), 0)
  INTO v_total_orders, v_gross_paise, v_discounts_paise, v_taxes_paise, v_net_paise
  FROM public.orders
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND status <> 'cancelled'
    AND (placed_at AT TIME ZONE 'Asia/Kolkata')::date = p_summary_date;

  SELECT
    COALESCE(SUM(amount_paise) FILTER (WHERE method = 'cash'), 0),
    COALESCE(SUM(amount_paise) FILTER (WHERE method <> 'cash'), 0)
  INTO v_cash_paise, v_digital_paise
  FROM public.payments
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND status = 'captured'
    AND (paid_at AT TIME ZONE 'Asia/Kolkata')::date = p_summary_date;

  SELECT COALESCE(SUM(amount_paise), 0)
  INTO v_refunds_paise
  FROM public.refunds
  WHERE tenant_id = p_tenant_id
    AND branch_id = p_branch_id
    AND status = 'refunded'
    AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = p_summary_date;

  INSERT INTO public.daily_sales_summaries (
    tenant_id, branch_id, summary_date,
    total_orders, gross_sales_paise, discounts_paise, taxes_paise,
    net_sales_paise, cash_sales_paise, digital_sales_paise, refunds_paise
  )
  VALUES (
    p_tenant_id, p_branch_id, p_summary_date,
    v_total_orders, v_gross_paise, v_discounts_paise, v_taxes_paise,
    v_net_paise, v_cash_paise, v_digital_paise, v_refunds_paise
  )
  ON CONFLICT (branch_id, summary_date) DO UPDATE
    SET total_orders = EXCLUDED.total_orders,
        gross_sales_paise = EXCLUDED.gross_sales_paise,
        discounts_paise = EXCLUDED.discounts_paise,
        taxes_paise = EXCLUDED.taxes_paise,
        net_sales_paise = EXCLUDED.net_sales_paise,
        cash_sales_paise = EXCLUDED.cash_sales_paise,
        digital_sales_paise = EXCLUDED.digital_sales_paise,
        refunds_paise = EXCLUDED.refunds_paise;

  RETURN jsonb_build_object(
    'summary_date', p_summary_date,
    'total_orders', v_total_orders,
    'net_sales_paise', v_net_paise
  );
END;
$$;-- ============================================================================
-- MIGRATION 012: AI Advisory Insights Indexes & Human-in-the-Loop Dismissal RPC
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_ai_insights_branch_active
  ON public.ai_insights(branch_id, is_dismissed, generated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_forecasts_branch_date
  ON public.ai_forecasts(branch_id, forecast_date ASC);

CREATE OR REPLACE FUNCTION public.dismiss_ai_insight(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_insight_id UUID,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ai_insights
  SET is_dismissed = TRUE
  WHERE id = p_insight_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AI insight not found.';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id
  )
  VALUES (
    p_tenant_id, p_branch_id, p_actor_user_id, 'ai_insight.dismissed', 'ai_insight', p_insight_id::text
  );

  RETURN jsonb_build_object('ok', TRUE, 'insight_id', p_insight_id);
END;
$$;