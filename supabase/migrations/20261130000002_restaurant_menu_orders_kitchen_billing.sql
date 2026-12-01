-- ============================================================================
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
CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();