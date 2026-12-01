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
CREATE TRIGGER trg_memberships_updated_at BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();