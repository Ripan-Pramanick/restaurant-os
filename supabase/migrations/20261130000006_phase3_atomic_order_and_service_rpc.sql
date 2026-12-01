-- ============================================================================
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
SET search_path = public, extensions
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
  v_variant public.menu_variants%ROWTYPE;
  v_variant_id UUID;
  v_variant_name TEXT;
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
    v_variant_id := NULL;
    v_variant_name := NULL;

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
      v_variant_id := v_variant.id;
      v_variant_name := v_variant.name_en;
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
      v_variant_id,
      v_menu_item.name_en,
      v_variant_name,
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
SET search_path = public, extensions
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
$$;