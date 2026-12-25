-- =============================================================================
-- Migration 0007: Complete Leave Management & Shared Company Holiday Calendar
-- =============================================================================

-- 1. Extend existing leave_requests without breaking prior rows
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS duration_type text NOT NULL DEFAULT 'Full Day'
    CHECK (duration_type IN ('Full Day', 'First Half', 'Second Half')),
  ADD COLUMN IF NOT EXISTS attachment_url text,
  ADD COLUMN IF NOT EXISTS approval_comments text,
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- 2. Company Holidays (separate from employee leaves)
CREATE TABLE IF NOT EXISTS public.company_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  holiday_type text NOT NULL DEFAULT 'Company Holiday' CHECK (
    holiday_type IN ('National Holiday','Festival Holiday','Company Holiday','Optional Holiday','Special Holiday')
  ),
  description text,
  applicable_scope text NOT NULL DEFAULT 'All Employees',
  department text,
  location text,
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_company_holidays_dates ON public.company_holidays(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_company_holidays_published ON public.company_holidays(is_published, status);

-- 3. Holiday Change Logs (audit history)
CREATE TABLE IF NOT EXISTS public.holiday_change_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_id uuid REFERENCES public.company_holidays(id) ON DELETE SET NULL,
  action text NOT NULL,
  previous_data jsonb,
  new_data jsonb,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Leave Balances (per employee, leave type, year)
CREATE TABLE IF NOT EXISTS public.leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  leave_type text NOT NULL,
  allocated_days numeric(5,1) NOT NULL DEFAULT 12,
  used_days numeric(5,1) NOT NULL DEFAULT 0,
  remaining_days numeric(5,1) GENERATED ALWAYS AS (GREATEST(0, allocated_days - used_days)) STORED,
  year integer NOT NULL DEFAULT EXTRACT(YEAR FROM current_date)::integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, leave_type, year)
);

-- 5. Leave Approval History
CREATE TABLE IF NOT EXISTS public.leave_approval_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_request_id uuid NOT NULL REFERENCES public.leave_requests(id) ON DELETE CASCADE,
  action text NOT NULL,
  action_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  comments text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leave_approval_history_req ON public.leave_approval_history(leave_request_id, created_at DESC);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS trg_company_holidays_updated_at ON public.company_holidays;
CREATE TRIGGER trg_company_holidays_updated_at
  BEFORE UPDATE ON public.company_holidays
  FOR EACH ROW EXECUTE FUNCTION erp_private.set_updated_at();

DROP TRIGGER IF EXISTS trg_leave_balances_updated_at ON public.leave_balances;
CREATE TRIGGER trg_leave_balances_updated_at
  BEFORE UPDATE ON public.leave_balances
  FOR EACH ROW EXECUTE FUNCTION erp_private.set_updated_at();

-- Enable RLS
ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holiday_change_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_approval_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies: company_holidays
DROP POLICY IF EXISTS company_holidays_select ON public.company_holidays;
CREATE POLICY company_holidays_select ON public.company_holidays
  FOR SELECT TO authenticated
  USING (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR (erp_private.is_active_user() AND is_published = true AND status = 'Active')
  );

DROP POLICY IF EXISTS company_holidays_write ON public.company_holidays;
CREATE POLICY company_holidays_write ON public.company_holidays
  FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- RLS Policies: holiday_change_logs
DROP POLICY IF EXISTS holiday_change_logs_select ON public.holiday_change_logs;
CREATE POLICY holiday_change_logs_select ON public.holiday_change_logs
  FOR SELECT TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

DROP POLICY IF EXISTS holiday_change_logs_insert ON public.holiday_change_logs;
CREATE POLICY holiday_change_logs_insert ON public.holiday_change_logs
  FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- RLS Policies: leave_balances
DROP POLICY IF EXISTS leave_balances_select ON public.leave_balances;
CREATE POLICY leave_balances_select ON public.leave_balances
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
  );

DROP POLICY IF EXISTS leave_balances_write ON public.leave_balances;
CREATE POLICY leave_balances_write ON public.leave_balances
  FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- RLS Policies: leave_approval_history
DROP POLICY IF EXISTS leave_approval_history_select ON public.leave_approval_history;
CREATE POLICY leave_approval_history_select ON public.leave_approval_history
  FOR SELECT TO authenticated
  USING (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR erp_private.has_permission('leaves', 'approve')
    OR EXISTS (
      SELECT 1 FROM public.leave_requests lr
      WHERE lr.id = leave_approval_history.leave_request_id
        AND lr.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS leave_approval_history_insert ON public.leave_approval_history;
CREATE POLICY leave_approval_history_insert ON public.leave_approval_history
  FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_active_user());

-- Tighten leave_requests SELECT so managers with leaves:approve can see team leaves too
DROP POLICY IF EXISTS leave_requests_select ON public.leave_requests;
CREATE POLICY leave_requests_select ON public.leave_requests
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR erp_private.has_permission('leaves', 'approve')
  );

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.company_holidays,
  public.holiday_change_logs,
  public.leave_balances,
  public.leave_approval_history
TO authenticated, service_role;

-- Atomic Leave Approval / Rejection RPC (updates attendance + balance + history + notification)
CREATE OR REPLACE FUNCTION public.review_leave_request(
  p_leave_id uuid,
  p_action text,
  p_comments text DEFAULT NULL
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_lr public.leave_requests;
  v_day date;
  v_is_holiday boolean;
  v_yr integer;
BEGIN
  IF v_uid IS NULL OR NOT (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR erp_private.has_permission('leaves', 'approve')
  ) THEN
    RAISE EXCEPTION 'Permission denied to review leave requests.';
  END IF;

  IF p_action NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid action. Use Approved or Rejected.';
  END IF;

  SELECT * INTO v_lr FROM public.leave_requests WHERE id = p_leave_id;
  IF v_lr.id IS NULL THEN
    RAISE EXCEPTION 'Leave request not found.';
  END IF;
  IF v_lr.user_id = v_uid THEN
    RAISE EXCEPTION 'You cannot approve or reject your own leave request.';
  END IF;
  IF v_lr.status <> 'Pending' THEN
    RAISE EXCEPTION 'Only pending leave requests can be reviewed.';
  END IF;

  UPDATE public.leave_requests
  SET status = p_action,
      reviewed_by = v_uid,
      reviewed_at = now(),
      approval_comments = CASE WHEN p_action = 'Approved' THEN p_comments ELSE approval_comments END,
      rejection_reason = CASE WHEN p_action = 'Rejected' THEN p_comments ELSE rejection_reason END,
      review_note = p_comments
  WHERE id = p_leave_id
  RETURNING * INTO v_lr;

  INSERT INTO public.leave_approval_history (leave_request_id, action, action_by, comments)
  VALUES (p_leave_id, p_action, v_uid, p_comments);

  IF p_action = 'Approved' THEN
    -- Update attendance for each working day (skip weekends & published company holidays)
    v_day := v_lr.start_date;
    WHILE v_day <= v_lr.end_date LOOP
      IF EXTRACT(DOW FROM v_day) NOT IN (0, 6) THEN
        SELECT EXISTS (
          SELECT 1 FROM public.company_holidays h
          WHERE h.is_published = true AND h.status = 'Active'
            AND v_day BETWEEN h.start_date AND h.end_date
        ) INTO v_is_holiday;

        IF NOT v_is_holiday THEN
          INSERT INTO public.attendance (user_id, attendance_date, status, notes)
          VALUES (
            v_lr.user_id,
            v_day,
            CASE WHEN v_lr.duration_type = 'Full Day' THEN 'Leave' ELSE 'Half Day' END,
            'Approved ' || v_lr.leave_type
          )
          ON CONFLICT (user_id, attendance_date) DO UPDATE
            SET status = EXCLUDED.status,
                notes = EXCLUDED.notes
            WHERE public.attendance.check_in_at IS NULL;
        END IF;
      END IF;
      v_day := v_day + 1;
    END LOOP;

    -- Update leave balance (create default row if missing)
    v_yr := EXTRACT(YEAR FROM v_lr.start_date)::integer;
    INSERT INTO public.leave_balances (user_id, leave_type, allocated_days, used_days, year)
    VALUES (v_lr.user_id, v_lr.leave_type, 12, v_lr.days_count, v_yr)
    ON CONFLICT (user_id, leave_type, year) DO UPDATE
      SET used_days = public.leave_balances.used_days + v_lr.days_count;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, category, link_url)
  VALUES (
    v_lr.user_id,
    'Leave Request ' || p_action,
    'Your ' || v_lr.leave_type || ' (' || v_lr.start_date || ' to ' || v_lr.end_date || ') was ' || lower(p_action) ||
      CASE WHEN COALESCE(btrim(p_comments), '') <> '' THEN ': ' || p_comments ELSE '.' END,
    'leave',
    '/leaves'
  );

  INSERT INTO public.activity_logs (user_id, action, module, record_id, new_value)
  VALUES (v_uid, lower(p_action) || '_leave', 'leaves', p_leave_id::text, jsonb_build_object('status', p_action, 'comments', p_comments));

  RETURN v_lr;
END;
$$;

GRANT EXECUTE ON FUNCTION public.review_leave_request(uuid, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
