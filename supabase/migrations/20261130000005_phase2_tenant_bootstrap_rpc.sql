-- ============================================================================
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
$$;