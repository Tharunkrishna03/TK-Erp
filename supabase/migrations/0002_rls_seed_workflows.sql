-- =============================================================================
-- TK WEB DEVELOPMENT SERVICES ERP
-- Migration 0002: RBAC Seed, Row-Level Security (All 29 Tables), & Workflows
-- =============================================================================

-- =============================================================================
-- 1. PRIVATE RBAC HELPER FUNCTIONS (SECURITY DEFINER in unexposed schema)
-- =============================================================================
CREATE OR REPLACE FUNCTION erp_private.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION erp_private.has_role(p_role_slug text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND r.slug = p_role_slug
  );
$$;

CREATE OR REPLACE FUNCTION erp_private.is_super_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
  SELECT erp_private.has_role('super_admin') OR erp_private.has_role('admin');
$$;

CREATE OR REPLACE FUNCTION erp_private.has_permission(p_module text, p_action text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND (
        r.slug = 'super_admin'
        OR EXISTS (
          SELECT 1
          FROM public.role_permissions rp
          JOIN public.permissions perm ON perm.id = rp.permission_id
          WHERE rp.role_id = r.id
            AND perm.module = p_module
            AND perm.action = p_action
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION erp_private.is_active_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION erp_private.has_role(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION erp_private.is_super_or_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION erp_private.has_permission(text, text) FROM PUBLIC;

GRANT USAGE ON SCHEMA erp_private TO authenticated;
GRANT EXECUTE ON FUNCTION erp_private.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION erp_private.has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION erp_private.is_super_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION erp_private.has_permission(text, text) TO authenticated;

-- =============================================================================
-- 2. SEED ROLES, PERMISSIONS, DEFAULT MATRIX, & COMPANY SETTINGS
-- =============================================================================
INSERT INTO public.roles (slug, name, description, is_system) VALUES
  ('super_admin',     'Super Admin',                      'Full unrestricted system access', true),
  ('admin',           'Admin',                            'Operational administrator managing team and modules', true),
  ('bde',             'Business Development Executive',   'Handles leads, follow-ups, meetings, and quotations', true),
  ('sales_manager',   'Sales Manager',                    'Oversees team leads, assigns work, and approves quotations', true),
  ('project_manager', 'Project Manager',                  'Manages approved projects, tasks, and milestones', true),
  ('developer',       'Developer',                        'Works on assigned projects, tasks, and attendance', true),
  ('hr_manager',      'HR / Attendance Manager',          'Manages employee records, attendance, and leaves', true)
ON CONFLICT (slug) DO NOTHING;

-- Seed all module x action permissions
INSERT INTO public.permissions (module, action, description)
SELECT m.mod, a.act, initcap(a.act) || ' ' || replace(m.mod, '_', ' ')
FROM (VALUES
  ('dashboard'),
  ('leads'),
  ('followups'),
  ('meetings'),
  ('quotations'),
  ('clients'),
  ('projects'),
  ('tasks'),
  ('milestones'),
  ('payments'),
  ('employees'),
  ('attendance'),
  ('leaves'),
  ('reports'),
  ('notifications'),
  ('activity_logs'),
  ('roles'),
  ('settings')
) AS m(mod)
CROSS JOIN (VALUES
  ('view'), ('create'), ('edit'), ('delete'), ('approve'), ('export'), ('assign')
) AS a(act)
ON CONFLICT (module, action) DO NOTHING;

-- Helper: grant permissions to a role by module list & action list
DO $$
DECLARE
  v_admin uuid := (SELECT id FROM public.roles WHERE slug = 'admin');
  v_bde uuid := (SELECT id FROM public.roles WHERE slug = 'bde');
  v_sales uuid := (SELECT id FROM public.roles WHERE slug = 'sales_manager');
  v_pm uuid := (SELECT id FROM public.roles WHERE slug = 'project_manager');
  v_dev uuid := (SELECT id FROM public.roles WHERE slug = 'developer');
  v_hr uuid := (SELECT id FROM public.roles WHERE slug = 'hr_manager');
BEGIN
  -- Admin: almost everything except deleting roles/activity_logs
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_admin, id FROM public.permissions
  WHERE NOT (module IN ('roles', 'activity_logs') AND action = 'delete')
  ON CONFLICT DO NOTHING;

  -- BDE
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_bde, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module IN ('leads','followups','meetings','quotations') AND action IN ('view','create','edit'))
     OR (module IN ('clients','notifications') AND action = 'view')
     OR (module = 'attendance' AND action IN ('view','create'))
     OR (module = 'leaves' AND action IN ('view','create'))
  ON CONFLICT DO NOTHING;

  -- Sales Manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_sales, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module IN ('leads','followups','meetings','quotations','clients') AND action IN ('view','create','edit','approve','export','assign'))
     OR (module = 'reports' AND action IN ('view','export'))
     OR (module = 'notifications' AND action = 'view')
     OR (module = 'attendance' AND action IN ('view','create'))
     OR (module = 'leaves' AND action IN ('view','create'))
  ON CONFLICT DO NOTHING;

  -- Project Manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_pm, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module IN ('projects','tasks','milestones') AND action IN ('view','create','edit','assign','approve','export'))
     OR (module IN ('clients','quotations','payments','reports','notifications') AND action = 'view')
     OR (module = 'attendance' AND action IN ('view','create'))
     OR (module = 'leaves' AND action IN ('view','create'))
  ON CONFLICT DO NOTHING;

  -- Developer
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_dev, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module IN ('projects','milestones','notifications') AND action = 'view')
     OR (module = 'tasks' AND action IN ('view','edit'))
     OR (module = 'attendance' AND action IN ('view','create'))
     OR (module = 'leaves' AND action IN ('view','create'))
  ON CONFLICT DO NOTHING;

  -- HR / Attendance Manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_hr, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module IN ('employees','attendance','leaves') AND action IN ('view','create','edit','approve','export'))
     OR (module = 'reports' AND action IN ('view','export'))
     OR (module = 'notifications' AND action = 'view')
  ON CONFLICT DO NOTHING;
END;
$$;

INSERT INTO public.company_settings (id, company_name, default_tax_rate, currency)
VALUES (1, 'TK Web Development Services', 18, 'INR')
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 3. AUTH.USERS -> PROFILES TRIGGER (inactive by default until authorized)
-- =============================================================================
CREATE OR REPLACE FUNCTION erp_private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, erp_private
AS $$
DECLARE
  v_role_slug text := COALESCE(NEW.raw_app_meta_data ->> 'role', '');
  v_is_invited boolean := (v_role_slug <> '' AND EXISTS (SELECT 1 FROM public.roles WHERE slug = v_role_slug));
  v_role_id uuid;
BEGIN
  INSERT INTO public.profiles (id, email, full_name, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), split_part(COALESCE(NEW.email, ''), '@', 1)),
    v_is_invited
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_is_invited THEN
    SELECT id INTO v_role_id FROM public.roles WHERE slug = v_role_slug;
    IF v_role_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (NEW.id, v_role_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION erp_private.handle_new_auth_user();

-- =============================================================================
-- 4. ENABLE ROW-LEVEL SECURITY ON ALL 29 TABLES
-- =============================================================================
ALTER TABLE public.profiles               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_activities        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followups              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_versions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_milestones     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_tasks          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings       ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 5. RLS POLICIES (TO authenticated, explicit SELECT/INSERT/UPDATE/DELETE)
-- =============================================================================

-- PROFILES
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR erp_private.is_active_user());
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = true)
  WITH CHECK (id = (SELECT auth.uid()) AND is_active = true);
CREATE POLICY profiles_manage_admin ON public.profiles FOR ALL TO authenticated
  USING (erp_private.has_permission('employees', 'edit') OR erp_private.is_super_or_admin())
  WITH CHECK (erp_private.has_permission('employees', 'edit') OR erp_private.is_super_or_admin());

-- ROLES, PERMISSIONS, ROLE_PERMISSIONS, USER_ROLES
CREATE POLICY roles_select ON public.roles FOR SELECT TO authenticated USING (erp_private.is_active_user());
CREATE POLICY roles_write ON public.roles FOR ALL TO authenticated
  USING (erp_private.has_role('super_admin') OR erp_private.has_permission('roles', 'edit'))
  WITH CHECK (erp_private.has_role('super_admin') OR erp_private.has_permission('roles', 'edit'));

CREATE POLICY permissions_select ON public.permissions FOR SELECT TO authenticated USING (erp_private.is_active_user());

CREATE POLICY role_permissions_select ON public.role_permissions FOR SELECT TO authenticated USING (erp_private.is_active_user());
CREATE POLICY role_permissions_write ON public.role_permissions FOR ALL TO authenticated
  USING (erp_private.has_role('super_admin') OR erp_private.has_permission('roles', 'edit'))
  WITH CHECK (erp_private.has_role('super_admin') OR erp_private.has_permission('roles', 'edit'));

CREATE POLICY user_roles_select ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR erp_private.is_active_user());
CREATE POLICY user_roles_write ON public.user_roles FOR ALL TO authenticated
  USING (erp_private.has_role('super_admin') OR (erp_private.has_permission('roles', 'assign') AND user_id <> (SELECT auth.uid())))
  WITH CHECK (erp_private.has_role('super_admin') OR (erp_private.has_permission('roles', 'assign') AND user_id <> (SELECT auth.uid())));

-- EMPLOYEES
CREATE POLICY employees_select ON public.employees FOR SELECT TO authenticated
  USING (erp_private.is_active_user());
CREATE POLICY employees_insert ON public.employees FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('employees', 'create'));
CREATE POLICY employees_update ON public.employees FOR UPDATE TO authenticated
  USING (erp_private.has_permission('employees', 'edit'))
  WITH CHECK (erp_private.has_permission('employees', 'edit'));
CREATE POLICY employees_delete ON public.employees FOR DELETE TO authenticated
  USING (erp_private.has_permission('employees', 'delete'));

-- LEADS (BDE sees assigned/created; managers/admins see all)
CREATE POLICY leads_select ON public.leads FOR SELECT TO authenticated
  USING (
    erp_private.has_permission('leads', 'view')
    AND (
      erp_private.is_super_or_admin()
      OR erp_private.has_role('sales_manager')
      OR assigned_to = (SELECT auth.uid())
      OR created_by = (SELECT auth.uid())
      OR assigned_to IS NULL
    )
  );
CREATE POLICY leads_insert ON public.leads FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('leads', 'create'));
CREATE POLICY leads_update ON public.leads FOR UPDATE TO authenticated
  USING (
    erp_private.has_permission('leads', 'edit')
    AND (erp_private.is_super_or_admin() OR erp_private.has_role('sales_manager') OR assigned_to = (SELECT auth.uid()) OR created_by = (SELECT auth.uid()))
  )
  WITH CHECK (erp_private.has_permission('leads', 'edit'));
CREATE POLICY leads_delete ON public.leads FOR DELETE TO authenticated
  USING (erp_private.has_permission('leads', 'delete'));

-- LEAD ASSIGNMENTS & ACTIVITIES
CREATE POLICY lead_assignments_select ON public.lead_assignments FOR SELECT TO authenticated
  USING (erp_private.has_permission('leads', 'view'));
CREATE POLICY lead_assignments_insert ON public.lead_assignments FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('leads', 'assign') OR erp_private.has_permission('leads', 'create'));

CREATE POLICY lead_activities_select ON public.lead_activities FOR SELECT TO authenticated
  USING (erp_private.has_permission('leads', 'view'));
CREATE POLICY lead_activities_insert ON public.lead_activities FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('leads', 'view'));

-- FOLLOWUPS
CREATE POLICY followups_select ON public.followups FOR SELECT TO authenticated
  USING (
    erp_private.has_permission('followups', 'view')
    AND (erp_private.is_super_or_admin() OR erp_private.has_role('sales_manager') OR assigned_to = (SELECT auth.uid()) OR created_by = (SELECT auth.uid()))
  );
CREATE POLICY followups_insert ON public.followups FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('followups', 'create'));
CREATE POLICY followups_update ON public.followups FOR UPDATE TO authenticated
  USING (erp_private.has_permission('followups', 'edit'))
  WITH CHECK (erp_private.has_permission('followups', 'edit'));
CREATE POLICY followups_delete ON public.followups FOR DELETE TO authenticated
  USING (erp_private.has_permission('followups', 'delete'));

-- MEETINGS
CREATE POLICY meetings_select ON public.meetings FOR SELECT TO authenticated
  USING (erp_private.has_permission('meetings', 'view'));
CREATE POLICY meetings_insert ON public.meetings FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('meetings', 'create'));
CREATE POLICY meetings_update ON public.meetings FOR UPDATE TO authenticated
  USING (erp_private.has_permission('meetings', 'edit'))
  WITH CHECK (erp_private.has_permission('meetings', 'edit'));
CREATE POLICY meetings_delete ON public.meetings FOR DELETE TO authenticated
  USING (erp_private.has_permission('meetings', 'delete'));

-- CLIENTS
CREATE POLICY clients_select ON public.clients FOR SELECT TO authenticated
  USING (erp_private.has_permission('clients', 'view'));
CREATE POLICY clients_insert ON public.clients FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('clients', 'create') OR erp_private.has_permission('quotations', 'approve'));
CREATE POLICY clients_update ON public.clients FOR UPDATE TO authenticated
  USING (erp_private.has_permission('clients', 'edit'))
  WITH CHECK (erp_private.has_permission('clients', 'edit'));
CREATE POLICY clients_delete ON public.clients FOR DELETE TO authenticated
  USING (erp_private.has_permission('clients', 'delete'));

-- QUOTATIONS, ITEMS, VERSIONS
CREATE POLICY quotations_select ON public.quotations FOR SELECT TO authenticated
  USING (erp_private.has_permission('quotations', 'view'));
CREATE POLICY quotations_insert ON public.quotations FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('quotations', 'create'));
CREATE POLICY quotations_update ON public.quotations FOR UPDATE TO authenticated
  USING (erp_private.has_permission('quotations', 'edit') OR erp_private.has_permission('quotations', 'approve'))
  WITH CHECK (erp_private.has_permission('quotations', 'edit') OR erp_private.has_permission('quotations', 'approve'));
CREATE POLICY quotations_delete ON public.quotations FOR DELETE TO authenticated
  USING (erp_private.has_permission('quotations', 'delete'));

CREATE POLICY quotation_items_select ON public.quotation_items FOR SELECT TO authenticated
  USING (erp_private.has_permission('quotations', 'view'));
CREATE POLICY quotation_items_write ON public.quotation_items FOR ALL TO authenticated
  USING (erp_private.has_permission('quotations', 'create') OR erp_private.has_permission('quotations', 'edit'))
  WITH CHECK (erp_private.has_permission('quotations', 'create') OR erp_private.has_permission('quotations', 'edit'));

CREATE POLICY quotation_versions_select ON public.quotation_versions FOR SELECT TO authenticated
  USING (erp_private.has_permission('quotations', 'view'));
CREATE POLICY quotation_versions_insert ON public.quotation_versions FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('quotations', 'create') OR erp_private.has_permission('quotations', 'edit'));

-- PROJECTS, MEMBERS, MILESTONES, TASKS, COMMENTS, DOCUMENTS
CREATE POLICY projects_select ON public.projects FOR SELECT TO authenticated
  USING (
    erp_private.has_permission('projects', 'view')
    AND (
      erp_private.is_super_or_admin()
      OR erp_private.has_role('project_manager')
      OR project_manager_id = (SELECT auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = id AND pm.user_id = (SELECT auth.uid()))
    )
  );
CREATE POLICY projects_insert ON public.projects FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('projects', 'create'));
CREATE POLICY projects_update ON public.projects FOR UPDATE TO authenticated
  USING (erp_private.has_permission('projects', 'edit'))
  WITH CHECK (erp_private.has_permission('projects', 'edit'));
CREATE POLICY projects_delete ON public.projects FOR DELETE TO authenticated
  USING (erp_private.has_permission('projects', 'delete'));

CREATE POLICY project_members_select ON public.project_members FOR SELECT TO authenticated
  USING (erp_private.has_permission('projects', 'view'));
CREATE POLICY project_members_write ON public.project_members FOR ALL TO authenticated
  USING (erp_private.has_permission('projects', 'assign') OR erp_private.has_permission('projects', 'edit'))
  WITH CHECK (erp_private.has_permission('projects', 'assign') OR erp_private.has_permission('projects', 'edit'));

CREATE POLICY project_milestones_select ON public.project_milestones FOR SELECT TO authenticated
  USING (erp_private.has_permission('milestones', 'view') OR erp_private.has_permission('projects', 'view'));
CREATE POLICY project_milestones_write ON public.project_milestones FOR ALL TO authenticated
  USING (erp_private.has_permission('milestones', 'edit') OR erp_private.has_permission('projects', 'edit'))
  WITH CHECK (erp_private.has_permission('milestones', 'edit') OR erp_private.has_permission('projects', 'edit'));

CREATE POLICY project_tasks_select ON public.project_tasks FOR SELECT TO authenticated
  USING (
    erp_private.has_permission('tasks', 'view')
    AND (
      erp_private.is_super_or_admin()
      OR erp_private.has_role('project_manager')
      OR assigned_to = (SELECT auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_tasks.project_id AND pm.user_id = (SELECT auth.uid()))
    )
  );
CREATE POLICY project_tasks_insert ON public.project_tasks FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('tasks', 'create'));
CREATE POLICY project_tasks_update ON public.project_tasks FOR UPDATE TO authenticated
  USING (erp_private.has_permission('tasks', 'edit') OR assigned_to = (SELECT auth.uid()))
  WITH CHECK (erp_private.has_permission('tasks', 'edit') OR assigned_to = (SELECT auth.uid()));
CREATE POLICY project_tasks_delete ON public.project_tasks FOR DELETE TO authenticated
  USING (erp_private.has_permission('tasks', 'delete'));

CREATE POLICY task_comments_select ON public.task_comments FOR SELECT TO authenticated
  USING (erp_private.has_permission('tasks', 'view'));
CREATE POLICY task_comments_insert ON public.task_comments FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('tasks', 'view') AND user_id = (SELECT auth.uid()));

CREATE POLICY project_documents_select ON public.project_documents FOR SELECT TO authenticated
  USING (erp_private.has_permission('projects', 'view'));
CREATE POLICY project_documents_insert ON public.project_documents FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('projects', 'edit') OR erp_private.has_permission('projects', 'create'));
CREATE POLICY project_documents_delete ON public.project_documents FOR DELETE TO authenticated
  USING (erp_private.has_permission('projects', 'delete'));

-- PAYMENTS (restricted financial data)
CREATE POLICY payments_select ON public.payments FOR SELECT TO authenticated
  USING (erp_private.has_permission('payments', 'view'));
CREATE POLICY payments_insert ON public.payments FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('payments', 'create'));
CREATE POLICY payments_update ON public.payments FOR UPDATE TO authenticated
  USING (erp_private.has_permission('payments', 'edit'))
  WITH CHECK (erp_private.has_permission('payments', 'edit'));
CREATE POLICY payments_delete ON public.payments FOR DELETE TO authenticated
  USING (erp_private.has_permission('payments', 'delete'));

-- ATTENDANCE & CORRECTIONS
CREATE POLICY attendance_select ON public.attendance FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));
CREATE POLICY attendance_insert_own ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_active_user() AND (user_id = (SELECT auth.uid()) OR erp_private.has_permission('attendance', 'edit')));
CREATE POLICY attendance_update_hr ON public.attendance FOR UPDATE TO authenticated
  USING (erp_private.has_permission('attendance', 'edit'))
  WITH CHECK (erp_private.has_permission('attendance', 'edit'));

CREATE POLICY attendance_corrections_select ON public.attendance_corrections FOR SELECT TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));
CREATE POLICY attendance_corrections_insert ON public.attendance_corrections FOR INSERT TO authenticated
  WITH CHECK (erp_private.has_permission('attendance', 'edit'));

-- LEAVE REQUESTS & HOLIDAYS
CREATE POLICY leave_requests_select ON public.leave_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));
CREATE POLICY leave_requests_insert ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_active_user() AND user_id = (SELECT auth.uid()));
CREATE POLICY leave_requests_update ON public.leave_requests FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR erp_private.has_permission('leaves', 'approve'))
  WITH CHECK (user_id = (SELECT auth.uid()) OR erp_private.has_permission('leaves', 'approve'));

CREATE POLICY holidays_select ON public.holidays FOR SELECT TO authenticated
  USING (erp_private.is_active_user());
CREATE POLICY holidays_write ON public.holidays FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- NOTIFICATIONS
CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY notifications_insert_auth ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_active_user());

-- ACTIVITY LOGS (Immutable: SELECT for authorized, INSERT for active users, NO UPDATE/DELETE)
CREATE POLICY activity_logs_select ON public.activity_logs FOR SELECT TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_permission('activity_logs', 'view'));
CREATE POLICY activity_logs_insert ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (erp_private.is_active_user());

-- COMPANY SETTINGS
CREATE POLICY company_settings_select ON public.company_settings FOR SELECT TO authenticated
  USING (erp_private.is_active_user());
CREATE POLICY company_settings_update ON public.company_settings FOR UPDATE TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_permission('settings', 'edit'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_permission('settings', 'edit'));

-- =============================================================================
-- 6. TRANSACTIONAL WORKFLOW RPCS
-- =============================================================================

-- Server-timestamped check-in (prevents duplicate check-ins & spoofed timestamps)
CREATE OR REPLACE FUNCTION public.attendance_check_in(
  p_status text DEFAULT 'Present',
  p_notes text DEFAULT NULL
)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, erp_private
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_local_time time := (now() AT TIME ZONE 'Asia/Kolkata')::time;
  v_work_start time;
  v_grace integer;
  v_is_late boolean := false;
  v_row public.attendance;
BEGIN
  IF v_uid IS NULL OR NOT erp_private.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF EXISTS (SELECT 1 FROM public.attendance WHERE user_id = v_uid AND attendance_date = v_today AND check_in_at IS NOT NULL) THEN
    RAISE EXCEPTION 'You have already checked in today.';
  END IF;

  SELECT work_start_time, late_grace_minutes INTO v_work_start, v_grace FROM public.company_settings WHERE id = 1;
  IF v_work_start IS NOT NULL THEN
    v_is_late := v_local_time > (v_work_start + make_interval(mins => COALESCE(v_grace, 15)));
  END IF;

  INSERT INTO public.attendance (user_id, attendance_date, check_in_at, status, notes, is_late)
  VALUES (v_uid, v_today, now(), COALESCE(NULLIF(p_status, ''), 'Present'), p_notes, v_is_late)
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Server-timestamped check-out with automatic working_hours calculation
CREATE OR REPLACE FUNCTION public.attendance_check_out(
  p_break_minutes integer DEFAULT 0,
  p_notes text DEFAULT NULL
)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, erp_private
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_row public.attendance;
  v_hours numeric(5,2);
BEGIN
  IF v_uid IS NULL OR NOT erp_private.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_row FROM public.attendance WHERE user_id = v_uid AND attendance_date = v_today;
  IF v_row.id IS NULL OR v_row.check_in_at IS NULL THEN
    RAISE EXCEPTION 'No check-in found for today.';
  END IF;
  IF v_row.check_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'You have already checked out today.';
  END IF;

  v_hours := GREATEST(0, round((EXTRACT(EPOCH FROM (now() - v_row.check_in_at)) / 3600.0 - COALESCE(p_break_minutes, 0) / 60.0)::numeric, 2));

  UPDATE public.attendance
  SET check_out_at = now(),
      break_minutes = COALESCE(p_break_minutes, 0),
      working_hours = v_hours,
      notes = COALESCE(p_notes, notes)
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Atomic Quotation -> Client -> Project conversion with 11 standard milestones
CREATE OR REPLACE FUNCTION public.convert_quotation_to_project(p_quotation_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, erp_private
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_q public.quotations;
  v_client_id uuid;
  v_project_id uuid;
  v_existing_project uuid;
  v_lead public.leads;
BEGIN
  IF NOT (erp_private.has_permission('quotations', 'approve') OR erp_private.has_permission('projects', 'create') OR erp_private.is_super_or_admin()) THEN
    RAISE EXCEPTION 'Permission denied to convert quotation to project.';
  END IF;

  SELECT * INTO v_q FROM public.quotations WHERE id = p_quotation_id;
  IF v_q.id IS NULL THEN
    RAISE EXCEPTION 'Quotation not found.';
  END IF;

  -- Prevent duplicate project conversion
  SELECT id INTO v_existing_project FROM public.projects WHERE quotation_id = p_quotation_id;
  IF v_existing_project IS NOT NULL THEN
    RETURN v_existing_project;
  END IF;

  -- Resolve or create Client without duplicates
  v_client_id := v_q.client_id;
  IF v_client_id IS NULL AND v_q.lead_id IS NOT NULL THEN
    SELECT id INTO v_client_id FROM public.clients WHERE lead_id = v_q.lead_id;
  END IF;

  IF v_client_id IS NULL THEN
    IF v_q.lead_id IS NOT NULL THEN
      SELECT * INTO v_lead FROM public.leads WHERE id = v_q.lead_id;
    END IF;
    INSERT INTO public.clients (
      lead_id, business_name, contact_person, mobile, whatsapp, email,
      address, city, state, business_category, created_by
    ) VALUES (
      v_q.lead_id,
      v_q.client_business_name,
      COALESCE(v_q.contact_person, v_lead.contact_person),
      COALESCE(v_q.client_mobile, v_lead.mobile),
      v_lead.whatsapp,
      COALESCE(v_q.client_email, v_lead.email),
      v_q.client_address,
      v_lead.city,
      v_lead.state,
      v_lead.business_category,
      v_uid
    )
    RETURNING id INTO v_client_id;
  END IF;

  -- Update quotation as Accepted & link client
  UPDATE public.quotations
  SET status = 'Accepted', client_id = v_client_id, approved_by = COALESCE(approved_by, v_uid), approved_at = COALESCE(approved_at, now())
  WHERE id = p_quotation_id;

  -- Mark lead as Converted
  IF v_q.lead_id IS NOT NULL THEN
    UPDATE public.leads SET status = 'Converted' WHERE id = v_q.lead_id;
    INSERT INTO public.lead_activities (lead_id, user_id, activity_type, summary)
    VALUES (v_q.lead_id, v_uid, 'converted', 'Converted to Client & Project from quotation ' || v_q.quotation_number);
  END IF;

  -- Create Project
  INSERT INTO public.projects (
    name, client_id, quotation_id, project_type, description, scope_of_work,
    budget, start_date, status, created_by
  ) VALUES (
    v_q.client_business_name || ' Website',
    v_client_id,
    v_q.id,
    'Business Website',
    v_q.project_description,
    v_q.scope_of_work,
    v_q.grand_total,
    current_date,
    'Planning',
    v_uid
  )
  RETURNING id INTO v_project_id;

  -- Seed the 11 standard web development milestones
  INSERT INTO public.project_milestones (project_id, title, sequence_order) VALUES
    (v_project_id, 'Requirement Collection', 1),
    (v_project_id, 'UI/UX Design', 2),
    (v_project_id, 'Design Approval', 3),
    (v_project_id, 'Frontend Development', 4),
    (v_project_id, 'Backend Development', 5),
    (v_project_id, 'Database Integration', 6),
    (v_project_id, 'Testing and Quality Assurance', 7),
    (v_project_id, 'Client Review', 8),
    (v_project_id, 'Final Revisions', 9),
    (v_project_id, 'Deployment', 10),
    (v_project_id, 'Project Handover', 11);

  -- Audit log
  INSERT INTO public.activity_logs (user_id, action, module, record_id, new_value)
  VALUES (v_uid, 'convert_to_project', 'quotations', p_quotation_id::text, jsonb_build_object('project_id', v_project_id, 'client_id', v_client_id));

  RETURN v_project_id;
END;
$$;

-- Automatically update project progress percentage whenever tasks change
CREATE OR REPLACE FUNCTION erp_private.recalculate_project_progress()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_id uuid := COALESCE(NEW.project_id, OLD.project_id);
  v_avg integer;
BEGIN
  SELECT COALESCE(round(avg(
    CASE WHEN status = 'Completed' THEN 100 ELSE progress_percentage END
  ))::integer, 0)
  INTO v_avg
  FROM public.project_tasks
  WHERE project_id = v_project_id;

  UPDATE public.projects SET progress_percentage = v_avg WHERE id = v_project_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_tasks_progress ON public.project_tasks;
CREATE TRIGGER trg_project_tasks_progress
  AFTER INSERT OR UPDATE OR DELETE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION erp_private.recalculate_project_progress();

-- Note: Enable Realtime on notifications in Supabase Dashboard -> Database -> Publications -> supabase_realtime
