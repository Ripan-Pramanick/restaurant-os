-- ============================================================================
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
$$;