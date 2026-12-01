-- ============================================================================
-- MIGRATION 012: AI Advisory Insights Indexes & Human-in-the-Loop Dismissal RPC
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_ai_insights_branch_active
  ON public.ai_insights(branch_id, is_dismissed, generated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_forecasts_branch_date
  ON public.ai_forecasts(branch_id, forecast_date ASC);

CREATE OR REPLACE FUNCTION public.dismiss_ai_insight(
  p_tenant_id UUID,
  p_branch_id UUID,
  p_insight_id UUID,
  p_actor_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ai_insights
  SET is_dismissed = TRUE
  WHERE id = p_insight_id
    AND tenant_id = p_tenant_id
    AND branch_id = p_branch_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AI insight not found.';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, branch_id, actor_user_id, action, resource_type, resource_id
  )
  VALUES (
    p_tenant_id, p_branch_id, p_actor_user_id, 'ai_insight.dismissed', 'ai_insight', p_insight_id::text
  );

  RETURN jsonb_build_object('ok', TRUE, 'insight_id', p_insight_id);
END;
$$;