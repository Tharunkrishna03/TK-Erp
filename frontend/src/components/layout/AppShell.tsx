"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Target,
  PhoneCall,
  Calendar,
  FileText,
  Building2,
  FolderKanban,
  CheckSquare,
  Flag,
  CreditCard,
  Users,
  GraduationCap,
  Clock,
  CalendarOff,
  BarChart3,
  Bell,
  ShieldCheck,
  KeyRound,
  Settings,
  Globe,
  LogOut,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  ShieldAlert,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { DEPARTMENTS, NAV_SECTIONS } from "@/lib/constants";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button, Input, Select } from "@/components/ui";
import { TkAiAssistant } from "@/components/ai/TkAiAssistant";
import { FormDirtyGuard } from "@/components/providers/FormDirtyGuard";

const ICON_MAP: Record<string, React.ReactNode> = {
  LayoutDashboard: <LayoutDashboard className="h-[18px] w-[18px]" />,
  Target: <Target className="h-[18px] w-[18px]" />,
  PhoneCall: <PhoneCall className="h-[18px] w-[18px]" />,
  Calendar: <Calendar className="h-[18px] w-[18px]" />,
  FileText: <FileText className="h-[18px] w-[18px]" />,
  Building2: <Building2 className="h-[18px] w-[18px]" />,
  FolderKanban: <FolderKanban className="h-[18px] w-[18px]" />,
  CheckSquare: <CheckSquare className="h-[18px] w-[18px]" />,
  Flag: <Flag className="h-[18px] w-[18px]" />,
  CreditCard: <CreditCard className="h-[18px] w-[18px]" />,
  Users: <Users className="h-[18px] w-[18px]" />,
  GraduationCap: <GraduationCap className="h-[18px] w-[18px]" />,
  Clock: <Clock className="h-[18px] w-[18px]" />,
  CalendarOff: <CalendarOff className="h-[18px] w-[18px]" />,
  BarChart3: <BarChart3 className="h-[18px] w-[18px]" />,
  Bell: <Bell className="h-[18px] w-[18px]" />,
  ShieldCheck: <ShieldCheck className="h-[18px] w-[18px]" />,
  KeyRound: <KeyRound className="h-[18px] w-[18px]" />,
  Settings: <Settings className="h-[18px] w-[18px]" />,
  Globe: <Globe className="h-[18px] w-[18px]" />,
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { userId, profile, roles, can, isLoading, refreshAuth, signOut } = useAuth();
  const { showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  // First-time onboarding modal state
  const [obName, setObName] = useState("");
  const [obPhone, setObPhone] = useState("");
  const [obDepartment, setObDepartment] = useState("Developer");
  const [obDesignation, setObDesignation] = useState("");
  const [obSaving, setObSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setObName(profile.full_name || "");
      setObPhone(profile.phone || "");
      setObDepartment(profile.department || "Developer");
      setObDesignation(profile.designation || "");
    }
  }, [profile]);

  const handleSaveOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !obName.trim() || !obPhone.trim() || !obDepartment.trim() || !obDesignation.trim()) {
      showToast("All fields required", "Please fill in all your details to continue.", "warning");
      return;
    }
    setObSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: obName.trim(),
          phone: obPhone.replace(/\D/g, "").slice(0, 15) || obPhone.trim(),
          department: obDepartment.trim(),
          designation: obDesignation.trim(),
          onboarding_completed: true,
        })
        .eq("id", userId);
      if (error) throw error;
      await refreshAuth();
      showToast("Profile completed!", "Welcome to TK Infotechsoft ERP.", "success");
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setObSaving(false);
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem("tk_erp_theme");
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      setDarkMode(true);
    }
  }, []);

  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const fetchUnread = async () => {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id)
        .eq("is_read", false);
      setUnreadCount(count ?? 0);
    };
    fetchUnread();
    const timer = window.setInterval(fetchUnread, 60_000);
    return () => window.clearInterval(timer);
  }, [profile?.id]);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("tk_erp_theme", next ? "dark" : "light");
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/leads?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  useEffect(() => {
    if (!isLoading && !userId) {
      router.replace("/login");
    }
  }, [isLoading, userId, router]);

  if (!isLoading && !userId) {
    return null;
  }

  if (!isLoading && profile && !profile.is_active) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#E5EBED] p-4 dark:bg-[#161817]">
        <div className="erp-section max-w-md p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#FA4548]/12 text-[#FA4548]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#29291F] dark:text-[#f1f3f2]">
            Account Pending Authorization
          </h1>
          <p className="mt-2 text-sm text-[#777873] dark:text-[#b0b3ae]">
            Your account ({profile.email}) is not yet activated. Only users authorized by the Super Administrator can access TK Web Development Services ERP.
          </p>
          <Button variant="outline" className="mt-6 w-full" onClick={signOut} leftIcon={<LogOut className="h-4 w-4" />}>
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      isLoading || !profile ? true : item.module === "notifications" || can(item.module, "view")
    ),
  })).filter((section) => section.items.length > 0);

  const primaryRole = roles[0]?.name || "Team Member";
  const initials = (profile?.full_name || profile?.email || "TK")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const currentLabel =
    NAV_SECTIONS.flatMap((s) => s.items).find((i) => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href + "/")))?.label ||
    "Overview";

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#E5EBED] text-[#29291F] dark:bg-[#161817] dark:text-[#f1f3f2]">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-[#29291F]/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Clean White Rounded Sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-50 flex shrink-0 flex-col border-r border-[#E3E5E4] bg-[#FFFFFF] transition-all duration-200 lg:static lg:m-3 lg:mr-0 lg:h-[calc(100dvh-24px)] lg:rounded-[28px] lg:border lg:shadow-[0_8px_28px_rgba(41,41,31,0.05)] dark:border-[#323734] dark:bg-[#1f2220]",
          collapsed ? "w-[78px]" : "w-[264px]",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && (
            <Link href="/dashboard" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5 overflow-hidden">
              <img
                src="/logo.png"
                alt="TK Infotechsoft"
                className="h-10 w-10 shrink-0 rounded-[12px] bg-white object-contain p-1 shadow-[0_4px_12px_rgba(41,41,31,0.08)]"
              />
              <div className="leading-tight whitespace-nowrap">
                <span className="block text-sm font-extrabold tracking-tight text-[#29291F] dark:text-white">
                  TK Infotechsoft
                </span>
                <span className="block text-[10px] font-medium text-[#777873]">ERP Suite</span>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden h-8 w-8 items-center justify-center rounded-[10px] bg-[#EDEDEA] text-[#29291F] hover:bg-[#e1e1dd] lg:flex dark:bg-[#282c2a] dark:text-[#f1f3f2]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#EDEDEA] text-[#29291F] lg:hidden dark:bg-[#282c2a] dark:text-[#f1f3f2]"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {visibleSections.map((section, idx) => (
            <div key={section.title ?? `sec-${idx}`} className="space-y-1">
              {section.title && !collapsed && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#A0A19D]">
                  {section.title}
                </p>
              )}
              {section.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setSidebarOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-[14px] px-3.5 py-2 text-sm font-semibold transition-all lg:min-h-[40px]",
                      collapsed && "justify-center px-0",
                      isActive
                        ? "bg-[#FA4548] text-white shadow-[0_6px_16px_rgba(250,69,72,0.22)]"
                        : "text-[#777873] hover:bg-[#EDEDEA] hover:text-[#29291F] dark:text-[#b0b3ae] dark:hover:bg-[#282c2a] dark:hover:text-white"
                    )}
                  >
                    <span className="shrink-0">{ICON_MAP[item.icon]}</span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E3E5E4] p-3 dark:border-[#323734]">
          <div className={cn("flex items-center gap-2.5 rounded-[16px] bg-[#EDEDEA] p-2.5 dark:bg-[#282c2a]", collapsed && "justify-center p-2")}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[#29291F] text-xs font-bold text-white dark:bg-[#FA4548]">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name || "Profile"} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </div>
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#29291F] dark:text-white">
                    {profile?.full_name || profile?.email || "User"}
                  </p>
                  <p className="truncate text-[10px] font-medium text-[#777873] dark:text-[#b0b3ae]">{primaryRole}</p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  title="Sign out"
                  className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[#777873] hover:bg-white hover:text-[#E45A5A] dark:hover:bg-[#1f2220]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="no-print shrink-0 flex h-16 items-center justify-between gap-3 border-b border-[#E3E5E4]/80 bg-[#E5EBED]/90 px-4 backdrop-blur-md sm:px-6 lg:border-b-0 lg:pt-3 dark:border-[#323734] dark:bg-[#161817]/90">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#E3E5E4] bg-white text-[#29291F] lg:hidden dark:border-[#323734] dark:bg-[#1f2220] dark:text-white"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs font-semibold text-[#777873] sm:flex">
              <span>TK Infotechsoft</span>
              <span>/</span>
              <span className="text-[#29291F] dark:text-white">{currentLabel}</span>
            </div>
            <form onSubmit={handleGlobalSearch} className="relative ml-auto hidden w-full max-w-xs md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A19D]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search businesses..."
                className="h-10 w-full rounded-[14px] border border-[#E3E5E4] bg-white pl-10 pr-4 text-xs font-medium text-[#29291F] placeholder:text-[#A0A19D] focus:border-[#FA4548] focus:outline-none dark:border-[#323734] dark:bg-[#1f2220] dark:text-white"
              />
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-[14px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#1f2220] dark:text-white"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              href="/notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-[14px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#1f2220] dark:text-white"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FA4548] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href="/settings"
              title={profile?.full_name || profile?.email || "Profile"}
              aria-label="Profile settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[#E3E5E4] bg-[#29291F] text-xs font-bold text-white hover:opacity-90 dark:border-[#323734] dark:bg-[#FA4548]"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name || "Profile"} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-[1600px] space-y-5 p-4 sm:p-6">
          {!isLoading && (!profile || roles.length === 0) && (
            <div className="no-print flex flex-col gap-2 rounded-[22px] border border-[#E3E5E4] bg-white p-4 text-[#29291F] shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-[#323734] dark:bg-[#1f2220] dark:text-white">
              <div className="text-xs">
                <p className="font-bold text-[#FA4548]">Database / Role Setup Required</p>
                <p className="mt-0.5 text-[#777873] dark:text-[#b0b3ae]">
                  {!profile
                    ? "Your profile was not found in public.profiles. Run supabase/migrations/0001_initial_schema.sql and 0002_rls_seed_workflows.sql in Supabase SQL Editor."
                    : "Your account has no assigned role yet, so create/edit forms are restricted by RBAC."}
                </p>
              </div>
              <Link href="/settings" className="shrink-0">
                <Button size="xs" variant="secondary">Open Settings</Button>
              </Link>
            </div>
          )}
          {children}
          </div>
        </main>
      </div>

      {/* Mandatory First-Time Login User Details Modal */}
      {!isLoading && profile && profile.is_active && !profile.onboarding_completed && (
        <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-[#29291F]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-[#E3E5E4] bg-white p-6 shadow-2xl sm:p-7 dark:border-[#323734] dark:bg-[#1f2220]">
            <div className="mb-5 text-center">
              <img
                src="/logo.png"
                alt="TK Infotechsoft"
                className="mx-auto mb-3 h-12 w-12 rounded-[14px] bg-[#EDEDEA]/70 object-contain p-1.5"
              />
              <h2 className="text-lg font-extrabold text-[#29291F] dark:text-[#f1f3f2]">
                Complete Your Profile
              </h2>
            </div>
            <form onSubmit={handleSaveOnboarding} className="space-y-3.5">
              <Input
                label="Full Name / Username"
                required
                value={obName}
                onChange={(e) => setObName(e.target.value)}
                placeholder="Enter your display name"
              />
              <Input
                label="Mobile Number"
                type="tel"
                inputMode="numeric"
                required
                maxLength={15}
                value={obPhone}
                onChange={(e) => setObPhone(e.target.value.replace(/\D/g, "").slice(0, 15))}
                placeholder="Digits only (e.g. 9876543210)"
              />
              <Select
                label="Department"
                required
                value={obDepartment}
                onChange={(e) => setObDepartment(e.target.value)}
                options={DEPARTMENTS.map((d) => ({ label: d, value: d }))}
              />
              <Input
                label="Job Title / Designation"
                required
                value={obDesignation}
                onChange={(e) => setObDesignation(e.target.value)}
                placeholder="e.g. Full-Stack Developer"
              />
              <Button type="submit" size="lg" className="mt-2 w-full" isLoading={obSaving}>
                Save &amp; Continue
              </Button>
            </form>
          </div>
        </div>
      )}

      <FormDirtyGuard />
      <TkAiAssistant />
    </div>
  );
}
