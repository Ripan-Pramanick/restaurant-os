-- ============================================================================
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
$$;