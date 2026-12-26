-- =============================================================================
-- Migration 0010: Complete Internship Management System
-- =============================================================================

CREATE SEQUENCE IF NOT EXISTS seq_intern_program_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_intern_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_intern_cert_number START 1;

-- 1. Internship Programs
CREATE TABLE IF NOT EXISTS public.internship_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_code text NOT NULL UNIQUE DEFAULT ('INTP-' || lpad(nextval('seq_intern_program_code')::text, 4, '0')),
  title text NOT NULL,
  description text,
  department text,
  domain text,
  internship_type text NOT NULL DEFAULT 'Online' CHECK (internship_type IN ('Online', 'Offline', 'Hybrid')),
  duration_label text NOT NULL DEFAULT '3 Months',
  vacancies integer NOT NULL DEFAULT 1 CHECK (vacancies >= 1),
  eligibility text,
  required_skills text,
  start_date date,
  end_date date,
  is_paid boolean NOT NULL DEFAULT false,
  stipend_amount numeric(10,2) NOT NULL DEFAULT 0,
  mentor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  application_deadline date,
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Internship Applications
CREATE TABLE IF NOT EXISTS public.internship_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid REFERENCES public.internship_programs(id) ON DELETE SET NULL,
  candidate_name text NOT NULL,
  email text NOT NULL,
  mobile text,
  college text,
  degree text,
  department text,
  graduation_year integer,
  resume_url text,
  skills text,
  status text NOT NULL DEFAULT 'Applied' CHECK (
    status IN ('Applied','Under Review','Shortlisted','Interview Scheduled','Selected','Rejected','Withdrawn')
  ),
  review_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Intern Profiles (linked to auth profiles; avoids duplicating public.employees)
CREATE TABLE IF NOT EXISTS public.intern_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  intern_code text NOT NULL UNIQUE DEFAULT ('INT-' || lpad(nextval('seq_intern_code')::text, 4, '0')),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  application_id uuid UNIQUE REFERENCES public.internship_applications(id) ON DELETE SET NULL,
  program_id uuid REFERENCES public.internship_programs(id) ON DELETE SET NULL,
  mentor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  department text,
  start_date date,
  end_date date,
  progress_percentage integer NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Discontinued')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Internship Evaluations
CREATE TABLE IF NOT EXISTS public.internship_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  intern_id uuid NOT NULL REFERENCES public.intern_profiles(id) ON DELETE CASCADE,
  mentor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  technical_score integer NOT NULL DEFAULT 0 CHECK (technical_score BETWEEN 0 AND 10),
  communication_score integer NOT NULL DEFAULT 0 CHECK (communication_score BETWEEN 0 AND 10),
  problem_solving_score integer NOT NULL DEFAULT 0 CHECK (problem_solving_score BETWEEN 0 AND 10),
  attendance_score integer NOT NULL DEFAULT 0 CHECK (attendance_score BETWEEN 0 AND 10),
  task_completion_score integer NOT NULL DEFAULT 0 CHECK (task_completion_score BETWEEN 0 AND 10),
  professionalism_score integer NOT NULL DEFAULT 0 CHECK (professionalism_score BETWEEN 0 AND 10),
  final_score numeric(5,2) NOT NULL DEFAULT 0,
  feedback text,
  remarks text,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Internship Certificates
CREATE TABLE IF NOT EXISTS public.internship_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number text NOT NULL UNIQUE DEFAULT ('TK-CERT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('seq_intern_cert_number')::text, 4, '0')),
  intern_id uuid NOT NULL UNIQUE REFERENCES public.intern_profiles(id) ON DELETE CASCADE,
  intern_name text NOT NULL,
  program_title text NOT NULL,
  department text,
  duration_label text,
  issue_date date NOT NULL DEFAULT current_date,
  issued_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_intern_apps_program ON public.internship_applications(program_id, status);
CREATE INDEX IF NOT EXISTS idx_intern_profiles_mentor ON public.intern_profiles(mentor_id);
CREATE INDEX IF NOT EXISTS idx_intern_profiles_status ON public.intern_profiles(status);
CREATE INDEX IF NOT EXISTS idx_intern_evals_intern ON public.internship_evaluations(intern_id);

-- Updated-at triggers
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['internship_programs','internship_applications','intern_profiles'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION erp_private.set_updated_at();',
      t, t
    );
  END LOOP;
END;
$$;

-- New RBAC Roles: mentor, intern
INSERT INTO public.roles (slug, name, description, is_system) VALUES
  ('mentor', 'Mentor', 'Mentors assigned interns, reviews tasks, and submits evaluations', true),
  ('intern', 'Intern', 'Views own internship, attendance, leave, tasks, feedback, and certificate', true)
ON CONFLICT (slug) DO NOTHING;

-- New Module Permissions: internships
INSERT INTO public.permissions (module, action, description)
SELECT 'internships', a.act, initcap(a.act) || ' internships'
FROM (VALUES ('view'),('create'),('edit'),('delete'),('approve'),('export'),('assign')) AS a(act)
ON CONFLICT (module, action) DO NOTHING;

DO $$
DECLARE
  v_admin uuid := (SELECT id FROM public.roles WHERE slug = 'admin');
  v_hr uuid := (SELECT id FROM public.roles WHERE slug = 'hr_manager');
  v_mentor uuid := (SELECT id FROM public.roles WHERE slug = 'mentor');
  v_intern uuid := (SELECT id FROM public.roles WHERE slug = 'intern');
BEGIN
  -- Admin & HR: full internship management
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_admin, id FROM public.permissions WHERE module = 'internships'
  ON CONFLICT DO NOTHING;

  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_hr, id FROM public.permissions WHERE module = 'internships'
  ON CONFLICT DO NOTHING;

  -- Mentor: dashboard, internships (view/edit), tasks, milestones, attendance, leaves
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_mentor, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module = 'internships' AND action IN ('view','edit'))
     OR (module IN ('tasks','milestones') AND action IN ('view','create','edit','assign'))
     OR (module IN ('attendance','leaves') AND action IN ('view','create'))
     OR (module = 'notifications' AND action = 'view')
  ON CONFLICT DO NOTHING;

  -- Intern: strictly self-service view/apply
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT v_intern, id FROM public.permissions
  WHERE (module = 'dashboard' AND action = 'view')
     OR (module = 'internships' AND action = 'view')
     OR (module = 'tasks' AND action IN ('view','edit'))
     OR (module = 'attendance' AND action IN ('view','create'))
     OR (module = 'leaves' AND action IN ('view','create'))
     OR (module = 'notifications' AND action = 'view')
  ON CONFLICT DO NOTHING;
END;
$$;

-- Enable RLS on all 5 tables
ALTER TABLE public.internship_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internship_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internship_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internship_certificates ENABLE ROW LEVEL SECURITY;

-- Policies: internship_programs
DROP POLICY IF EXISTS internship_programs_select ON public.internship_programs;
CREATE POLICY internship_programs_select ON public.internship_programs FOR SELECT TO authenticated
  USING (erp_private.is_active_user());
DROP POLICY IF EXISTS internship_programs_write ON public.internship_programs;
CREATE POLICY internship_programs_write ON public.internship_programs FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- Policies: internship_applications
DROP POLICY IF EXISTS internship_applications_select ON public.internship_applications;
CREATE POLICY internship_applications_select ON public.internship_applications FOR SELECT TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));
DROP POLICY IF EXISTS internship_applications_write ON public.internship_applications;
CREATE POLICY internship_applications_write ON public.internship_applications FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- Policies: intern_profiles
DROP POLICY IF EXISTS intern_profiles_select ON public.intern_profiles;
CREATE POLICY intern_profiles_select ON public.intern_profiles FOR SELECT TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR mentor_id = (SELECT auth.uid())
    OR erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
  );
DROP POLICY IF EXISTS intern_profiles_write ON public.intern_profiles;
CREATE POLICY intern_profiles_write ON public.intern_profiles FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- Policies: internship_evaluations
DROP POLICY IF EXISTS internship_evaluations_select ON public.internship_evaluations;
CREATE POLICY internship_evaluations_select ON public.internship_evaluations FOR SELECT TO authenticated
  USING (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR mentor_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.intern_profiles ip WHERE ip.id = internship_evaluations.intern_id AND ip.profile_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS internship_evaluations_write ON public.internship_evaluations;
CREATE POLICY internship_evaluations_write ON public.internship_evaluations FOR ALL TO authenticated
  USING (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR EXISTS (SELECT 1 FROM public.intern_profiles ip WHERE ip.id = internship_evaluations.intern_id AND ip.mentor_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR EXISTS (SELECT 1 FROM public.intern_profiles ip WHERE ip.id = internship_evaluations.intern_id AND ip.mentor_id = (SELECT auth.uid()))
  );

-- Policies: internship_certificates
DROP POLICY IF EXISTS internship_certificates_select ON public.internship_certificates;
CREATE POLICY internship_certificates_select ON public.internship_certificates FOR SELECT TO authenticated
  USING (
    erp_private.is_super_or_admin()
    OR erp_private.has_role('hr_manager')
    OR EXISTS (SELECT 1 FROM public.intern_profiles ip WHERE ip.id = internship_certificates.intern_id AND ip.profile_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS internship_certificates_write ON public.internship_certificates;
CREATE POLICY internship_certificates_write ON public.internship_certificates FOR ALL TO authenticated
  USING (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'))
  WITH CHECK (erp_private.is_super_or_admin() OR erp_private.has_role('hr_manager'));

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.internship_programs,
  public.internship_applications,
  public.intern_profiles,
  public.internship_evaluations,
  public.internship_certificates
TO authenticated, service_role;

GRANT USAGE, SELECT ON SEQUENCE
  public.seq_intern_program_code,
  public.seq_intern_code,
  public.seq_intern_cert_number
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
