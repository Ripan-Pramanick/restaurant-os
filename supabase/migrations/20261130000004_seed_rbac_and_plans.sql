-- ============================================================================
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
ON CONFLICT (code) DO NOTHING;