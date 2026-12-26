export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "assign";

export type ErpModule =
  | "dashboard"
  | "leads"
  | "followups"
  | "meetings"
  | "quotations"
  | "clients"
  | "projects"
  | "tasks"
  | "milestones"
  | "payments"
  | "employees"
  | "internships"
  | "attendance"
  | "leaves"
  | "reports"
  | "notifications"
  | "activity_logs"
  | "roles"
  | "settings";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  designation?: string | null;
  department?: string | null;
  is_active: boolean;
  onboarding_completed: boolean;
  last_login_at?: string | null;
  created_at?: string;
}

export interface Role {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  is_system: boolean;
}

export interface Permission {
  id: string;
  module: ErpModule;
  action: PermissionAction;
  description?: string | null;
}

export interface AuthContextValue {
  userId: string | null;
  profile: UserProfile | null;
  roles: Role[];
  permissions: Set<string>;
  isLoading: boolean;
  hasRole: (slug: string) => boolean;
  can: (module: ErpModule, action?: PermissionAction) => boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface Lead {
  id: string;
  lead_code: string;
  business_name: string;
  contact_person?: string | null;
  mobile?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  business_category?: string | null;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  google_maps_url?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  existing_website_url?: string | null;
  business_description?: string | null;
  lead_source?: string | null;
  additional_notes?: string | null;
  website_status: string;
  priority: "High" | "Medium" | "Low";
  status: string;
  assigned_to?: string | null;
  created_by?: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  assignee?: Pick<UserProfile, "id" | "full_name" | "email"> | null;
}

export interface LeadActivity {
  id: string;
  lead_id: string;
  user_id?: string | null;
  activity_type: string;
  summary: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  actor?: Pick<UserProfile, "full_name" | "email"> | null;
}

export interface Followup {
  id: string;
  lead_id: string;
  assigned_to?: string | null;
  followup_date: string;
  followup_time?: string | null;
  contact_method: string;
  purpose?: string | null;
  discussion_notes?: string | null;
  outcome?: string | null;
  next_followup_date?: string | null;
  status: "Pending" | "Completed" | "Rescheduled" | "Cancelled";
  parent_followup_id?: string | null;
  created_at: string;
  lead?: Pick<Lead, "id" | "lead_code" | "business_name" | "contact_person" | "mobile" | "website_status" | "status"> | null;
  assignee?: Pick<UserProfile, "id" | "full_name"> | null;
}

export interface Meeting {
  id: string;
  lead_id?: string | null;
  business_name: string;
  contact_person?: string | null;
  title: string;
  meeting_type: string;
  meeting_date: string;
  start_time: string;
  end_time?: string | null;
  location?: string | null;
  meeting_link?: string | null;
  assigned_to?: string | null;
  agenda?: string | null;
  notes?: string | null;
  outcome?: string | null;
  status: string;
  created_at: string;
  assignee?: Pick<UserProfile, "id" | "full_name"> | null;
}

export interface Client {
  id: string;
  client_code: string;
  lead_id?: string | null;
  business_name: string;
  contact_person?: string | null;
  mobile?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  business_category?: string | null;
  gst_number?: string | null;
  notes?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface QuotationItem {
  id?: string;
  quotation_id?: string;
  service_category: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number;
  tax_rate: number;
  line_total: number;
  sort_order?: number;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  version: number;
  parent_quotation_id?: string | null;
  lead_id?: string | null;
  client_id?: string | null;
  meeting_id?: string | null;
  quotation_date: string;
  valid_until?: string | null;
  client_business_name: string;
  contact_person?: string | null;
  client_address?: string | null;
  client_email?: string | null;
  client_mobile?: string | null;
  project_description?: string | null;
  scope_of_work?: string | null;
  features_included?: string | null;
  technologies_used?: string | null;
  delivery_timeline?: string | null;
  payment_terms?: string | null;
  hosting_domain_conditions?: string | null;
  maintenance_conditions?: string | null;
  client_responsibilities?: string | null;
  terms_and_conditions?: string | null;
  subtotal: number;
  discount_total: number;
  tax_rate: number;
  tax_total: number;
  grand_total: number;
  currency: string;
  status: string;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  items?: QuotationItem[];
}

export interface Project {
  id: string;
  project_code: string;
  name: string;
  client_id: string;
  quotation_id?: string | null;
  project_type?: string | null;
  description?: string | null;
  scope_of_work?: string | null;
  budget: number;
  start_date?: string | null;
  expected_delivery_date?: string | null;
  actual_completion_date?: string | null;
  project_manager_id?: string | null;
  priority: "High" | "Medium" | "Low";
  status: string;
  progress_percentage: number;
  created_at: string;
  client?: Pick<Client, "id" | "business_name" | "client_code"> | null;
  manager?: Pick<UserProfile, "id" | "full_name"> | null;
}

export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  description?: string | null;
  sequence_order: number;
  due_date?: string | null;
  completed_at?: string | null;
  status: "Pending" | "In Progress" | "Completed" | "Blocked";
  project?: Pick<Project, "id" | "name" | "project_code"> | null;
}

export interface ProjectTask {
  id: string;
  project_id: string;
  milestone_id?: string | null;
  title: string;
  description?: string | null;
  assigned_to?: string | null;
  priority: "High" | "Medium" | "Low";
  start_date?: string | null;
  due_date?: string | null;
  status: "To Do" | "In Progress" | "Review" | "Completed" | "Blocked";
  progress_percentage: number;
  created_at: string;
  project?: Pick<Project, "id" | "name" | "project_code"> | null;
  assignee?: Pick<UserProfile, "id" | "full_name"> | null;
}

export interface Payment {
  id: string;
  invoice_number: string;
  project_id: string;
  client_id: string;
  payment_stage: string;
  total_project_amount: number;
  amount_received: number;
  balance_amount: number;
  payment_date: string;
  payment_method: string;
  transaction_reference?: string | null;
  notes?: string | null;
  status: string;
  created_at: string;
  project?: Pick<Project, "id" | "name" | "project_code" | "budget"> | null;
  client?: Pick<Client, "id" | "business_name" | "client_code" | "mobile" | "email"> | null;
}

export interface Employee {
  id: string;
  profile_id?: string | null;
  employee_code: string;
  full_name: string;
  email: string;
  mobile?: string | null;
  designation?: string | null;
  department?: string | null;
  joining_date?: string | null;
  employment_status: "active" | "inactive" | "on_leave" | "terminated";
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  attendance_date: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  break_minutes: number;
  working_hours: number;
  status: string;
  notes?: string | null;
  is_late: boolean;
  is_early_checkout: boolean;
  profile?: Pick<UserProfile, "id" | "full_name" | "email" | "designation" | "department"> | null;
}

export interface LeaveRequest {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  created_at: string;
  profile?: Pick<UserProfile, "id" | "full_name" | "email"> | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  category: string;
  link_url?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id?: string | null;
  action: string;
  module: string;
  record_id?: string | null;
  previous_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  created_at: string;
  actor?: Pick<UserProfile, "full_name" | "email"> | null;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  logo_url?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  gst_number?: string | null;
  default_tax_rate: number;
  currency: string;
  work_start_time: string;
  work_end_time: string;
  late_grace_minutes: number;
  default_terms?: string | null;
  default_payment_terms?: string | null;
  lead_prefix?: string;
  lead_padding?: number;
}
