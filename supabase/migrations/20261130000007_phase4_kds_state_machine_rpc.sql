-- ============================================================================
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
$$;