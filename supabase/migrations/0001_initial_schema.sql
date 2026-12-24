-- =============================================================================
-- TK WEB DEVELOPMENT SERVICES ERP
-- Migration 0001: Complete Normalized PostgreSQL Schema (29 Tables)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema for internal RBAC helpers (NOT exposed via Data API)
CREATE SCHEMA IF NOT EXISTS erp_private;
REVOKE ALL ON SCHEMA erp_private FROM PUBLIC;

-- Sequences for human-readable ERP codes
CREATE SEQUENCE IF NOT EXISTS seq_employee_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_lead_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_client_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_quotation_number START 1;
CREATE SEQUENCE IF NOT EXISTS seq_project_code START 1;
CREATE SEQUENCE IF NOT EXISTS seq_invoice_number START 1;

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION erp_private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. PROFILES (linked to auth.users)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  avatar_url text,
  designation text,
  department text,
  is_active boolean NOT NULL DEFAULT false,
  onboarding_completed boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 2. ROLES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 3. PERMISSIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module text NOT NULL,
  action text NOT NULL CHECK (action IN ('view','create','edit','delete','approve','export','assign')),
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (module, action)
);

-- =============================================================================
-- 4. ROLE_PERMISSIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role_id, permission_id)
);

-- =============================================================================
-- 5. USER_ROLES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_id)
);

-- =============================================================================
-- 6. EMPLOYEES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_code text NOT NULL UNIQUE DEFAULT ('EMP-' || lpad(nextval('seq_employee_code')::text, 4, '0')),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  mobile text,
  designation text,
  department text,
  joining_date date,
  employment_status text NOT NULL DEFAULT 'active' CHECK (employment_status IN ('active','inactive','on_leave','terminated')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 7. LEADS (Business Name is the ONLY required business field)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code text NOT NULL UNIQUE DEFAULT ('LD-' || lpad(nextval('seq_lead_code')::text, 5, '0')),
  business_name text NOT NULL,
  contact_person text,
  mobile text,
  whatsapp text,
  email text,
  business_category text,
  location text,
  city text,
  state text,
  country text DEFAULT 'India',
  google_maps_url text,
  instagram_url text,
  facebook_url text,
  existing_website_url text,
  business_description text,
  lead_source text,
  additional_notes text,
  website_status text NOT NULL DEFAULT 'No Website' CHECK (
    website_status IN ('No Website','Existing Website','Website Needs Redesign','Website Not Working','Unknown')
  ),
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status text NOT NULL DEFAULT 'New' CHECK (
    status IN (
      'New','Not Contacted','Contacted','Interested','Follow-up Required',
      'Meeting Scheduled','Proposal Sent','Negotiation','Approved',
      'Rejected','Not Interested','Converted'
    )
  ),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 8. LEAD_ASSIGNMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.lead_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  assigned_to uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text,
  is_current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 9. LEAD_ACTIVITIES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  activity_type text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 10. FOLLOWUPS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  followup_date date NOT NULL,
  followup_time time,
  contact_method text NOT NULL DEFAULT 'Phone' CHECK (
    contact_method IN ('Phone','WhatsApp','Email','Direct Visit','Other')
  ),
  purpose text,
  discussion_notes text,
  outcome text,
  next_followup_date date,
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending','Completed','Rescheduled','Cancelled')
  ),
  parent_followup_id uuid REFERENCES public.followups(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 11. MEETINGS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  business_name text NOT NULL,
  contact_person text,
  title text NOT NULL,
  meeting_type text NOT NULL DEFAULT 'Online Meeting' CHECK (
    meeting_type IN ('Online Meeting','Offline Meeting','Phone Discussion','Business Visit')
  ),
  meeting_date date NOT NULL,
  start_time time NOT NULL,
  end_time time,
  location text,
  meeting_link text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  agenda text,
  notes text,
  outcome text CHECK (
    outcome IS NULL OR outcome IN (
      'Interested','Need More Information','Budget Discussion',
      'Proposal Requested','Not Interested','Follow-up Required'
    )
  ),
  status text NOT NULL DEFAULT 'Scheduled' CHECK (
    status IN ('Scheduled','Confirmed','Completed','Rescheduled','Cancelled','Client Not Available')
  ),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 12. CLIENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code text NOT NULL UNIQUE DEFAULT ('CL-' || lpad(nextval('seq_client_code')::text, 4, '0')),
  lead_id uuid UNIQUE REFERENCES public.leads(id) ON DELETE SET NULL,
  business_name text NOT NULL,
  contact_person text,
  mobile text,
  whatsapp text,
  email text,
  address text,
  city text,
  state text,
  business_category text,
  gst_number text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 13. QUOTATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number text NOT NULL UNIQUE DEFAULT ('QT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('seq_quotation_number')::text, 4, '0')),
  version integer NOT NULL DEFAULT 1,
  parent_quotation_id uuid REFERENCES public.quotations(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  meeting_id uuid REFERENCES public.meetings(id) ON DELETE SET NULL,
  quotation_date date NOT NULL DEFAULT current_date,
  valid_until date,
  client_business_name text NOT NULL,
  contact_person text,
  client_address text,
  client_email text,
  client_mobile text,
  project_description text,
  scope_of_work text,
  features_included text,
  technologies_used text,
  delivery_timeline text,
  payment_terms text,
  hosting_domain_conditions text,
  maintenance_conditions text,
  client_responsibilities text,
  terms_and_conditions text,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'Draft' CHECK (
    status IN (
      'Draft','Pending Approval','Approved Internally','Sent to Client',
      'Viewed','Accepted','Rejected','Expired'
    )
  ),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 14. QUOTATION_ITEMS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  service_category text NOT NULL,
  description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 15. QUOTATION_VERSIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quotation_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  snapshot jsonb NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  change_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quotation_id, version_number)
);

-- =============================================================================
-- 16. PROJECTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code text NOT NULL UNIQUE DEFAULT ('PRJ-' || lpad(nextval('seq_project_code')::text, 4, '0')),
  name text NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  quotation_id uuid UNIQUE REFERENCES public.quotations(id) ON DELETE SET NULL,
  project_type text,
  description text,
  scope_of_work text,
  budget numeric(12,2) NOT NULL DEFAULT 0,
  start_date date,
  expected_delivery_date date,
  actual_completion_date date,
  project_manager_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status text NOT NULL DEFAULT 'Not Started' CHECK (
    status IN (
      'Not Started','Planning','Design','Development','Testing',
      'Client Review','Revisions','Deployment','Completed','On Hold','Cancelled'
    )
  ),
  progress_percentage integer NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 17. PROJECT_MEMBERS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role text NOT NULL DEFAULT 'Developer',
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);

-- =============================================================================
-- 18. PROJECT_MILESTONES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  sequence_order integer NOT NULL DEFAULT 0,
  due_date date,
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','In Progress','Completed','Blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 19. PROJECT_TASKS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  milestone_id uuid REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  start_date date,
  due_date date,
  status text NOT NULL DEFAULT 'To Do' CHECK (
    status IN ('To Do','In Progress','Review','Completed','Blocked')
  ),
  progress_percentage integer NOT NULL DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 20. TASK_COMMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.project_tasks(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 21. PROJECT_DOCUMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.project_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_path text NOT NULL,
  file_type text,
  file_size bigint,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 22. PAYMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE DEFAULT ('INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('seq_invoice_number')::text, 4, '0')),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  payment_stage text NOT NULL DEFAULT 'Advance Payment' CHECK (
    payment_stage IN ('Advance Payment','Development Milestone Payment','Final Payment')
  ),
  total_project_amount numeric(12,2) NOT NULL DEFAULT 0,
  amount_received numeric(12,2) NOT NULL DEFAULT 0,
  balance_amount numeric(12,2) NOT NULL DEFAULT 0,
  payment_date date NOT NULL DEFAULT current_date,
  payment_method text NOT NULL DEFAULT 'UPI',
  transaction_reference text,
  notes text,
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending','Partially Paid','Paid','Overdue','Refunded')
  ),
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 23. ATTENDANCE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance_date date NOT NULL DEFAULT current_date,
  check_in_at timestamptz,
  check_out_at timestamptz,
  break_minutes integer NOT NULL DEFAULT 0,
  working_hours numeric(5,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Present' CHECK (
    status IN ('Present','Absent','Half Day','Leave','Holiday','Work From Home')
  ),
  notes text,
  is_late boolean NOT NULL DEFAULT false,
  is_early_checkout boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, attendance_date)
);

-- =============================================================================
-- 24. ATTENDANCE_CORRECTIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id uuid NOT NULL REFERENCES public.attendance(id) ON DELETE CASCADE,
  corrected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  previous_data jsonb NOT NULL,
  new_data jsonb NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 25. LEAVE_REQUESTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  leave_type text NOT NULL DEFAULT 'Casual Leave',
  start_date date NOT NULL,
  end_date date NOT NULL,
  days_count numeric(4,1) NOT NULL DEFAULT 1,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected','Cancelled')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 26. HOLIDAYS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  holiday_date date NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 27. NOTIFICATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  link_url text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 28. ACTIVITY_LOGS (Immutable audit trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  module text NOT NULL,
  record_id text,
  previous_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 29. COMPANY_SETTINGS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.company_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name text NOT NULL DEFAULT 'TK Web Development Services',
  logo_url text,
  address text,
  phone text,
  email text,
  website text,
  gst_number text,
  default_tax_rate numeric(5,2) NOT NULL DEFAULT 18,
  currency text NOT NULL DEFAULT 'INR',
  work_start_time time NOT NULL DEFAULT '09:30',
  work_end_time time NOT NULL DEFAULT '18:30',
  late_grace_minutes integer NOT NULL DEFAULT 15,
  default_terms text,
  default_payment_terms text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- INDEXES (Foreign Keys + Common Query Filters)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads(status) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_leads_website_status ON public.leads(website_status) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads(assigned_to) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_leads_business_name ON public.leads(lower(business_name)) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_leads_city ON public.leads(lower(city)) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads(created_at DESC) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_lead_activities_lead ON public.lead_activities(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_followups_lead ON public.followups(lead_id);
CREATE INDEX IF NOT EXISTS idx_followups_date_status ON public.followups(followup_date, status);
CREATE INDEX IF NOT EXISTS idx_followups_assigned ON public.followups(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_meetings_date ON public.meetings(meeting_date, start_time);
CREATE INDEX IF NOT EXISTS idx_meetings_lead ON public.meetings(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON public.quotations(status);
CREATE INDEX IF NOT EXISTS idx_quotations_lead ON public.quotations(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_client ON public.quotations(client_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation ON public.quotation_items(quotation_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_client ON public.projects(client_id);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON public.project_members(user_id);
CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON public.project_milestones(project_id, sequence_order);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project ON public.project_tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned ON public.project_tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_payments_project ON public.payments(project_id);
CREATE INDEX IF NOT EXISTS idx_payments_client ON public.payments(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.payments(payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON public.attendance(user_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_user ON public.leave_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_module ON public.activity_logs(module, created_at DESC);

-- =============================================================================
-- UPDATED_AT TRIGGERS
-- =============================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles','roles','employees','leads','followups','meetings','clients',
    'quotations','projects','project_milestones','project_tasks','payments',
    'attendance','leave_requests','company_settings'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION erp_private.set_updated_at();',
      t, t
    );
  END LOOP;
END;
$$;
