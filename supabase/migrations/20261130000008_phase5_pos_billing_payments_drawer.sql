-- ============================================================================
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
$$;