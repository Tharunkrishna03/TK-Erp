import type { ErpModule, PermissionAction } from "./types";

export const WEBSITE_STATUSES = [
  "No Website",
  "Existing Website",
  "Website Needs Redesign",
  "Website Not Working",
  "Unknown",
] as const;

export const LEAD_PRIORITIES = ["High", "Medium", "Low"] as const;

export const LEAD_STATUSES = [
  "New",
  "Not Contacted",
  "Contacted",
  "Interested",
  "Follow-up Required",
  "Meeting Scheduled",
  "Proposal Sent",
  "Negotiation",
  "Approved",
  "Rejected",
  "Not Interested",
  "Converted",
] as const;

export const LEAD_SOURCES = [
  "Google Maps",
  "Cold Call",
  "WhatsApp Outreach",
  "Instagram",
  "Facebook",
  "Referral",
  "Walk-in Visit",
  "Website Inquiry",
  "Justdial / Directory",
  "Other",
] as const;

export const BUSINESS_CATEGORIES = [
  "Retail Shop",
  "Restaurant / Cafe",
  "Clinic / Healthcare",
  "Salon / Beauty",
  "Real Estate",
  "Education / Coaching",
  "Gym / Fitness",
  "Automobile / Service",
  "Home Services",
  "Photography / Studio",
  "Startup / Tech",
  "Manufacturing / B2B",
  "Other",
] as const;

export const CONTACT_METHODS = ["Phone", "WhatsApp", "Email", "Direct Visit", "Other"] as const;
export const FOLLOWUP_STATUSES = ["Pending", "Completed", "Rescheduled", "Cancelled"] as const;

export const MEETING_TYPES = [
  "Online Meeting",
  "Offline Meeting",
  "Phone Discussion",
  "Business Visit",
] as const;

export const MEETING_STATUSES = [
  "Scheduled",
  "Confirmed",
  "Completed",
  "Rescheduled",
  "Cancelled",
  "Client Not Available",
] as const;

export const MEETING_OUTCOMES = [
  "Interested",
  "Need More Information",
  "Budget Discussion",
  "Proposal Requested",
  "Not Interested",
  "Follow-up Required",
] as const;

export const SERVICE_CATEGORIES = [
  "Business Website",
  "Portfolio Website",
  "E-commerce Website",
  "Landing Page",
  "WordPress Website",
  "Custom Web Application",
  "Website Redesign",
  "Website Maintenance",
  "Domain Registration",
  "Hosting Services",
  "SEO Services",
] as const;

export const QUOTATION_STATUSES = [
  "Draft",
  "Pending Approval",
  "Approved Internally",
  "Sent to Client",
  "Viewed",
  "Accepted",
  "Rejected",
  "Expired",
] as const;

export const PROJECT_STATUSES = [
  "Not Started",
  "Planning",
  "Design",
  "Development",
  "Testing",
  "Client Review",
  "Revisions",
  "Deployment",
  "Completed",
  "On Hold",
  "Cancelled",
] as const;

export const STANDARD_MILESTONES = [
  "Requirement Collection",
  "UI/UX Design",
  "Design Approval",
  "Frontend Development",
  "Backend Development",
  "Database Integration",
  "Testing and Quality Assurance",
  "Client Review",
  "Final Revisions",
  "Deployment",
  "Project Handover",
] as const;

export const TASK_STATUSES = ["To Do", "In Progress", "Review", "Completed", "Blocked"] as const;

export const PAYMENT_STAGES = [
  "Advance Payment",
  "Development Milestone Payment",
  "Final Payment",
] as const;

export const PAYMENT_METHODS = ["UPI", "Bank Transfer", "NEFT / RTGS", "Card", "Cash", "Cheque", "Other"] as const;

export const PAYMENT_STATUSES = ["Pending", "Partially Paid", "Paid", "Overdue", "Refunded"] as const;

export const ATTENDANCE_STATUSES = [
  "Present",
  "Absent",
  "Half Day",
  "Leave",
  "Holiday",
  "Work From Home",
] as const;

export const LEAVE_TYPES = ["Casual Leave", "Sick Leave", "Earned Leave", "Unpaid Leave", "Other"] as const;

export const DEPARTMENTS = [
  "Executive",
  "Sales & Business Development",
  "Developer",
  "Business Analyst",
  "Video Editor",
  "UI/UX Design",
  "Project Management",
  "HR & Operations",
] as const;

export const ALL_MODULES: { id: ErpModule; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "leads", label: "Lead Management" },
  { id: "followups", label: "Follow-ups" },
  { id: "meetings", label: "Meetings" },
  { id: "quotations", label: "Quotations" },
  { id: "clients", label: "Clients" },
  { id: "projects", label: "Project Management" },
  { id: "tasks", label: "Tasks" },
  { id: "milestones", label: "Milestones" },
  { id: "payments", label: "Payments" },
  { id: "employees", label: "Employee Management" },
  { id: "internships", label: "Internship Management" },
  { id: "attendance", label: "Attendance" },
  { id: "leaves", label: "Leave Management" },
  { id: "reports", label: "Reports" },
  { id: "notifications", label: "Notifications" },
  { id: "activity_logs", label: "Activity Logs" },
  { id: "roles", label: "Role Management" },
  { id: "settings", label: "Settings" },
];

export const ALL_ACTIONS: PermissionAction[] = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "assign",
];

export interface NavItem {
  label: string;
  href: string;
  module: ErpModule;
  icon: string;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [{ label: "Dashboard", href: "/dashboard", module: "dashboard", icon: "LayoutDashboard" }],
  },
  {
    title: "Business Development",
    items: [
      { label: "Lead Management", href: "/leads", module: "leads", icon: "Target" },
      { label: "Follow-ups", href: "/followups", module: "followups", icon: "PhoneCall" },
      { label: "Meetings", href: "/meetings", module: "meetings", icon: "Calendar" },
      { label: "Quotations", href: "/quotations", module: "quotations", icon: "FileText" },
      { label: "Clients", href: "/clients", module: "clients", icon: "Building2" },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Project Management", href: "/projects", module: "projects", icon: "FolderKanban" },
      { label: "Tasks", href: "/tasks", module: "tasks", icon: "CheckSquare" },
      { label: "Milestones", href: "/milestones", module: "milestones", icon: "Flag" },
      { label: "Payments", href: "/payments", module: "payments", icon: "CreditCard" },
    ],
  },
  {
    title: "Employees",
    items: [
      { label: "Employee Management", href: "/employees", module: "employees", icon: "Users" },
      { label: "Internship Management", href: "/internships", module: "internships", icon: "GraduationCap" },
      { label: "Attendance", href: "/attendance", module: "attendance", icon: "Clock" },
      { label: "Leave Management", href: "/leaves", module: "leaves", icon: "CalendarOff" },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Reports", href: "/reports", module: "reports", icon: "BarChart3" },
      { label: "Notifications", href: "/notifications", module: "notifications", icon: "Bell" },
      { label: "Activity Logs", href: "/activity-logs", module: "activity_logs", icon: "ShieldCheck" },
      { label: "Role Management", href: "/roles", module: "roles", icon: "KeyRound" },
      { label: "Website CMS", href: "/website", module: "settings", icon: "Globe" },
      { label: "Settings", href: "/settings", module: "settings", icon: "Settings" },
    ],
  },
];
