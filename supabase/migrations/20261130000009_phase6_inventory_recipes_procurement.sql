-- ============================================================================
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
$$;