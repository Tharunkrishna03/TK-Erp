"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Copy,
  Eye,
  EyeOff,
  List,
  Pencil,
  Plus,
  Trash2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { exportToCsv, formatDate, todayIso } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  KPICard,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";

const LEAVE_TYPES = [
  "Casual Leave",
  "Sick Leave",
  "Earned Leave",
  "Personal Leave",
  "Unpaid Leave",
  "Optional Holiday",
] as const;

const DURATION_TYPES = ["Full Day", "First Half", "Second Half"] as const;

const HOLIDAY_TYPES = [
  "National Holiday",
  "Festival Holiday",
  "Company Holiday",
  "Optional Holiday",
  "Special Holiday",
] as const;

interface HolidayRow {
  id: string;
  holiday_name: string;
  start_date: string;
  end_date: string;
  holiday_type: string;
  description?: string | null;
  applicable_scope: string;
  department?: string | null;
  location?: string | null;
  status: "Active" | "Inactive";
  is_published: boolean;
}

interface LeaveRow {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  duration_type: string;
  days_count: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  approval_comments?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  profile?: { id: string; full_name: string; email: string } | null;
}

interface BalanceRow {
  id: string;
  leave_type: string;
  allocated_days: number;
  used_days: number;
  remaining_days: number;
  year: number;
}

type TabId = "calendar" | "my-leaves" | "approvals" | "holidays" | "balance";

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  kind: "holiday" | "optional" | "approved" | "pending";
  subtitle: string;
  description?: string | null;
  status: string;
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isDateInRange(day: string, start: string, end: string): boolean {
  return day >= start && day <= (end || start);
}

export default function LeavesPage() {
  const { userId, can, hasRole } = useAuth();
  const { showToast } = useToast();
  const isHolidayAdmin = hasRole("super_admin") || hasRole("admin") || hasRole("hr_manager");
  const canApprove = isHolidayAdmin || can("leaves", "approve");

  const [tab, setTab] = useState<TabId>("calendar");
  const [calendarView, setCalendarView] = useState<"month" | "agenda">("month");
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Selected event modal
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  // Apply leave modal
  const [isLeaveOpen, setIsLeaveOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<string>("Casual Leave");
  const [durationType, setDurationType] = useState<string>("Full Day");
  const [fromDate, setFromDate] = useState(todayIso());
  const [toDate, setToDate] = useState(todayIso());
  const [reason, setReason] = useState("");

  // Review modal
  const [reviewTarget, setReviewTarget] = useState<{ row: LeaveRow; action: "Approved" | "Rejected" } | null>(null);
  const [reviewComments, setReviewComments] = useState("");

  // Holiday form modal
  const [isHolidayOpen, setIsHolidayOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<HolidayRow | null>(null);
  const [hName, setHName] = useState("");
  const [hStart, setHStart] = useState(todayIso());
  const [hEnd, setHEnd] = useState("");
  const [hType, setHType] = useState<string>("Company Holiday");
  const [hDesc, setHDesc] = useState("");
  const [hScope, setHScope] = useState("All Employees");
  const [hDept, setHDept] = useState("");
  const [hLoc, setHLoc] = useState("");
  const [hPublished, setHPublished] = useState(true);

  // Delete holiday confirm
  const [deleteHolidayTarget, setDeleteHolidayTarget] = useState<HolidayRow | null>(null);

  // Mobile defaults to Agenda view cleanly
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setCalendarView("agenda");
    }
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [hRes, lRes, bRes] = await Promise.all([
        supabase.from("company_holidays").select("*").order("start_date", { ascending: true }),
        supabase
          .from("leave_requests")
          .select("*, profile:profiles!leave_requests_user_id_fkey(id, full_name, email)")
          .order("created_at", { ascending: false }),
        userId
          ? supabase
              .from("leave_balances")
              .select("*")
              .eq("user_id", userId)
              .eq("year", new Date().getFullYear())
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (hRes.error) throw hRes.error;
      if (lRes.error) throw lRes.error;
      setHolidays((hRes.data ?? []) as HolidayRow[]);
      setLeaves((lRes.data ?? []) as unknown as LeaveRow[]);
      setBalances((bRes.data ?? []) as BalanceRow[]);
    } catch (err) {
      showToast("Failed to load leave calendar", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Published active holiday date set (used for working-day calculation)
  const holidayOverlap = useMemo(() => {
    if (!fromDate) return [];
    const end = toDate || fromDate;
    return holidays.filter(
      (h) => h.is_published && h.status === "Active" && h.start_date <= end && h.end_date >= fromDate
    );
  }, [holidays, fromDate, toDate]);

  // Calculate working days excluding weekends and published holidays
  const calculatedDays = useMemo(() => {
    if (!fromDate) return 0;
    const start = new Date(`${fromDate}T00:00:00`);
    const end = new Date(`${(toDate || fromDate)}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
    if (durationType !== "Full Day" && fromDate === (toDate || fromDate)) {
      const dow = start.getDay();
      if (dow === 0 || dow === 6) return 0;
      const key = fromDate;
      const isHol = holidays.some((h) => h.is_published && h.status === "Active" && isDateInRange(key, h.start_date, h.end_date));
      return isHol ? 0 : 0.5;
    }
    let days = 0;
    const cur = new Date(start);
    while (cur <= end) {
      const dow = cur.getDay();
      const key = dateKey(cur);
      const isHol = holidays.some((h) => h.is_published && h.status === "Active" && isDateInRange(key, h.start_date, h.end_date));
      if (dow !== 0 && dow !== 6 && !isHol) days += 1;
      cur.setDate(cur.getDate() + 1);
    }
    return days;
  }, [fromDate, toDate, durationType, holidays]);

  const myLeaves = useMemo(() => leaves.filter((l) => l.user_id === userId), [leaves, userId]);
  const pendingApprovals = useMemo(() => leaves.filter((l) => l.status === "Pending"), [leaves]);
  const today = todayIso();

  const stats = useMemo(() => ({
    totalDays: myLeaves.filter((l) => l.status === "Approved").reduce((s, l) => s + Number(l.days_count || 0), 0),
    approved: myLeaves.filter((l) => l.status === "Approved").length,
    pending: myLeaves.filter((l) => l.status === "Pending").length,
    rejected: myLeaves.filter((l) => l.status === "Rejected").length,
    upcomingHolidays: holidays.filter((h) => h.is_published && h.status === "Active" && h.end_date >= today).length,
  }), [myLeaves, holidays, today]);

  const events: CalendarEvent[] = useMemo(() => {
    const list: CalendarEvent[] = [];
    for (const h of holidays) {
      if (!isHolidayAdmin && (!h.is_published || h.status !== "Active")) continue;
      list.push({
        id: `hol-${h.id}`,
        title: h.holiday_name,
        start: h.start_date,
        end: h.end_date || h.start_date,
        kind: h.holiday_type === "Optional Holiday" ? "optional" : "holiday",
        subtitle: h.holiday_type,
        description: h.description,
        status: h.is_published ? "Published" : "Draft",
      });
    }
    for (const l of leaves) {
      if (l.status === "Rejected" || l.status === "Cancelled") continue;
      if (l.status === "Pending" && !canApprove && l.user_id !== userId) continue;
      list.push({
        id: `lv-${l.id}`,
        title: `${l.profile?.full_name || "Employee"} · ${l.leave_type}`,
        start: l.start_date,
        end: l.end_date || l.start_date,
        kind: l.status === "Approved" ? "approved" : "pending",
        subtitle: `${l.duration_type} (${l.days_count}d)`,
        description: l.reason,
        status: l.status,
      });
    }
    return list.sort((a, b) => a.start.localeCompare(b.start));
  }, [holidays, leaves, isHolidayAdmin, canApprove, userId]);

  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return [
      ...Array.from({ length: firstDow }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
    ];
  }, [monthCursor]);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !fromDate || !reason.trim()) return;
    const end = toDate || fromDate;
    if (end < fromDate) {
      showToast("Invalid dates", "End date cannot be earlier than start date.", "warning");
      return;
    }
    // Check overlap with existing pending/approved leaves
    const overlap = myLeaves.some(
      (l) => (l.status === "Pending" || l.status === "Approved") && l.start_date <= end && l.end_date >= fromDate
    );
    if (overlap) {
      showToast("Overlapping request", "You already have a pending or approved leave on these dates.", "warning");
      return;
    }
    if (calculatedDays <= 0) {
      showToast("No working days", "Selected dates fall entirely on weekends or company holidays.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("leave_requests").insert({
        user_id: userId,
        leave_type: leaveType,
        start_date: fromDate,
        end_date: end,
        duration_type: durationType,
        days_count: calculatedDays,
        reason: reason.trim(),
        status: "Pending",
      });
      if (error) throw error;
      showToast("Leave submitted", `${calculatedDays} working day(s) requested.`, "success");
      setIsLeaveOpen(false);
      setReason("");
      await loadData();
    } catch (err) {
      showToast("Submit failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelLeave = async (row: LeaveRow) => {
    const supabase = createClient();
    const { error } = await supabase.from("leave_requests").update({ status: "Cancelled" }).eq("id", row.id);
    if (error) {
      showToast("Cancel failed", error.message, "error");
      return;
    }
    showToast("Leave cancelled", undefined, "success");
    await loadData();
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("review_leave_request", {
        p_leave_id: reviewTarget.row.id,
        p_action: reviewTarget.action,
        p_comments: reviewComments.trim() || null,
      });
      if (error) throw error;
      showToast(`Leave ${reviewTarget.action}`, "Attendance, balance, and notification updated.", "success");
      setReviewTarget(null);
      setReviewComments("");
      await loadData();
    } catch (err) {
      showToast("Review failed", err instanceof Error ? err.message : "Permission denied", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const openHolidayCreate = () => {
    setEditingHoliday(null);
    setHName("");
    setHStart(todayIso());
    setHEnd("");
    setHType("Company Holiday");
    setHDesc("");
    setHScope("All Employees");
    setHDept("");
    setHLoc("");
    setHPublished(true);
    setIsHolidayOpen(true);
  };

  const openHolidayEdit = (h: HolidayRow) => {
    setEditingHoliday(h);
    setHName(h.holiday_name);
    setHStart(h.start_date);
    setHEnd(h.end_date === h.start_date ? "" : h.end_date);
    setHType(h.holiday_type);
    setHDesc(h.description || "");
    setHScope(h.applicable_scope || "All Employees");
    setHDept(h.department || "");
    setHLoc(h.location || "");
    setHPublished(h.is_published);
    setIsHolidayOpen(true);
  };

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hName.trim() || !hStart) return;
    const endDate = hEnd && hEnd >= hStart ? hEnd : hStart;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        holiday_name: hName.trim(),
        start_date: hStart,
        end_date: endDate,
        holiday_type: hType,
        description: hDesc.trim() || null,
        applicable_scope: hScope,
        department: hDept.trim() || null,
        location: hLoc.trim() || null,
        status: "Active" as const,
        is_published: hPublished,
        updated_by: userId,
      };
      if (editingHoliday) {
        const { error } = await supabase.from("company_holidays").update(payload).eq("id", editingHoliday.id);
        if (error) throw error;
        await supabase.from("holiday_change_logs").insert({
          holiday_id: editingHoliday.id,
          action: "updated",
          previous_data: editingHoliday,
          new_data: payload,
          changed_by: userId,
        });
        showToast("Holiday updated", hName.trim(), "success");
      } else {
        const { data, error } = await supabase
          .from("company_holidays")
          .insert({ ...payload, created_by: userId })
          .select("id")
          .single();
        if (error) throw error;
        await supabase.from("holiday_change_logs").insert({
          holiday_id: data.id,
          action: "created",
          new_data: payload,
          changed_by: userId,
        });
        showToast("Holiday added", hPublished ? "Published to shared calendar." : "Saved as draft.", "success");
      }
      setIsHolidayOpen(false);
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const togglePublishHoliday = async (h: HolidayRow) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("company_holidays")
      .update({ is_published: !h.is_published, updated_by: userId })
      .eq("id", h.id);
    if (error) {
      showToast("Update failed", error.message, "error");
      return;
    }
    showToast(h.is_published ? "Unpublished" : "Published", h.holiday_name, "success");
    await loadData();
  };

  const confirmDeleteHoliday = async () => {
    if (!deleteHolidayTarget) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("company_holidays").delete().eq("id", deleteHolidayTarget.id);
      if (error) throw error;
      showToast("Holiday deleted", deleteHolidayTarget.holiday_name, "success");
      setDeleteHolidayTarget(null);
      await loadData();
    } catch (err) {
      showToast("Delete failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const copyPrevYearHolidays = async () => {
    const prevYear = new Date().getFullYear() - 1;
    const prev = holidays.filter((h) => h.start_date.startsWith(String(prevYear)));
    if (prev.length === 0) {
      showToast("No holidays found", `No holidays exist for ${prevYear}.`, "info");
      return;
    }
    const supabase = createClient();
    const rows = prev.map((h) => ({
      holiday_name: h.holiday_name,
      start_date: `${prevYear + 1}${h.start_date.slice(4)}`,
      end_date: `${prevYear + 1}${h.end_date.slice(4)}`,
      holiday_type: h.holiday_type,
      description: h.description,
      applicable_scope: h.applicable_scope,
      department: h.department,
      location: h.location,
      status: "Active",
      is_published: false,
      created_by: userId,
    }));
    const { error } = await supabase.from("company_holidays").insert(rows);
    if (error) {
      showToast("Copy failed", error.message, "error");
      return;
    }
    showToast("Copied holidays", `${rows.length} draft holidays created for ${prevYear + 1}.`, "success");
    await loadData();
  };

  const exportHolidays = () => {
    exportToCsv(
      "tk-company-holidays",
      ["Holiday Name", "Start Date", "End Date", "Type", "Scope", "Status", "Published"],
      holidays.map((h) => [h.holiday_name, h.start_date, h.end_date, h.holiday_type, h.applicable_scope, h.status, h.is_published ? "Yes" : "No"])
    );
  };

  const eventChipClass = (kind: CalendarEvent["kind"]) => {
    if (kind === "holiday") return "bg-[#FA4548] text-white";
    if (kind === "approved") return "bg-[#399B72] text-white";
    if (kind === "pending") return "bg-[#E9A23B] text-white";
    return "bg-[#29291F] text-white";
  };

  return (
    <>
      <PageHeader
        title="Leave & Holiday Calendar"
        actions={
          <>
            {isHolidayAdmin && (
              <Button size="sm" variant="outline" onClick={openHolidayCreate} leftIcon={<CalendarDays className="h-4 w-4" />}>
                Add Holiday
              </Button>
            )}
            <Button size="sm" onClick={() => setIsLeaveOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
              Apply Leave
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KPICard title="Leave Days Taken" value={stats.totalDays} icon={<CalendarOff className="h-5 w-5" />} />
        <KPICard title="Approved Leaves" value={stats.approved} icon={<CheckCircle2 className="h-5 w-5" />} />
        <KPICard title="Pending Requests" value={stats.pending} icon={<Clock className="h-5 w-5" />} />
        <KPICard title="Rejected Requests" value={stats.rejected} icon={<XCircle className="h-5 w-5" />} />
        <KPICard highlight className="col-span-2 lg:col-span-1" title="Upcoming Holidays" value={stats.upcomingHolidays} icon={<CalendarDays className="h-5 w-5" />} />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-[#E3E5E4] dark:border-[#323734]">
        {([
          { id: "calendar", label: "Company Calendar" },
          { id: "my-leaves", label: `My Leaves (${myLeaves.length})` },
          ...(canApprove ? [{ id: "approvals", label: `Pending Approvals (${pendingApprovals.length})` }] : []),
          { id: "holidays", label: `Company Holidays (${holidays.length})` },
          { id: "balance", label: "Leave Balance" },
        ] as { id: TabId; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
              tab === t.id ? "border-[#FA4548] text-[#FA4548]" : "border-transparent text-[#777873] hover:text-[#29291F] dark:hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingState label="Loading leave calendar..." />
      ) : tab === "calendar" ? (
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="min-w-[140px] text-center text-sm font-bold text-[#29291F] dark:text-white">
                {monthCursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </h2>
              <button
                type="button"
                onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-[12px] border border-[#E3E5E4] bg-[#EDEDEA]/60 p-0.5 dark:border-[#323734] dark:bg-[#282c2a]">
                <button
                  type="button"
                  onClick={() => setCalendarView("month")}
                  className={`rounded-[10px] px-2.5 py-1 text-xs font-semibold ${calendarView === "month" ? "bg-white text-[#29291F] shadow-xs dark:bg-[#1f2220] dark:text-white" : "text-[#777873]"}`}
                >
                  Month
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarView("agenda")}
                  className={`inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1 text-xs font-semibold ${calendarView === "agenda" ? "bg-white text-[#29291F] shadow-xs dark:bg-[#1f2220] dark:text-white" : "text-[#777873]"}`}
                >
                  <List className="h-3.5 w-3.5" /> Agenda
                </button>
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 text-[11px] font-medium text-[#777873]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#FA4548]" />Company Holiday</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#399B72]" />Approved Leave</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#E9A23B]" />Pending Leave</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#29291F]" />Optional Holiday</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#EDEDEA] border border-[#E3E5E4]" />Weekend</span>
          </div>

          {calendarView === "agenda" ? (
            <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
              {events.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#777873]">No holidays or leaves scheduled.</p>
              ) : (
                events.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#EDEDEA]/40 px-2 rounded-[10px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#29291F] dark:text-white">{ev.title}</p>
                      <p className="text-xs text-[#777873]">
                        {formatDate(ev.start)}{ev.end !== ev.start ? ` – ${formatDate(ev.end)}` : ""} · {ev.subtitle}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-[10px] px-2.5 py-1 text-[10px] font-semibold ${eventChipClass(ev.kind)}`}>
                      {ev.status}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 text-center text-[11px] font-bold uppercase text-[#A0A19D] pb-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((day, idx) => {
                    if (!day) return <div key={`empty-${idx}`} className="min-h-[82px]" />;
                    const key = dateKey(day);
                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                    const isToday = key === today;
                    const dayEvents = events.filter((e) => isDateInRange(key, e.start, e.end));
                    return (
                      <div
                        key={key}
                        className={`min-h-[82px] rounded-[12px] border p-1.5 ${
                          isToday
                            ? "border-[#FA4548] bg-[#FA4548]/5"
                            : isWeekend
                            ? "border-[#E3E5E4] bg-[#EDEDEA]/65 dark:border-[#323734] dark:bg-[#282c2a]/50"
                            : "border-[#E3E5E4] bg-white dark:border-[#323734] dark:bg-[#161817]"
                        }`}
                      >
                        <div className={`mb-1 text-[11px] font-bold ${isToday ? "text-[#FA4548]" : "text-[#777873]"}`}>
                          {day.getDate()}
                        </div>
                        <div className="space-y-1">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => setSelectedEvent(ev)}
                              className={`block w-full truncate rounded-[6px] px-1.5 py-0.5 text-left text-[10px] font-semibold ${eventChipClass(ev.kind)}`}
                            >
                              {ev.title}
                            </button>
                          ))}
                          {dayEvents.length > 2 && (
                            <span className="block px-1 text-[9px] font-semibold text-[#777873]">+{dayEvents.length - 2} more</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </Card>
      ) : tab === "my-leaves" ? (
        myLeaves.length === 0 ? (
          <EmptyState icon={<CalendarOff className="h-6 w-6" />} title="No leave requests yet" description="Apply for leave whenever you need time off." />
        ) : (
          <Card className="divide-y divide-[#E3E5E4] p-0 dark:divide-[#323734]">
            {myLeaves.map((lv) => (
              <div key={lv.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#29291F] dark:text-white">{lv.leave_type}</span>
                    <StatusBadge status={lv.status} />
                    <Badge>{lv.duration_type} · {lv.days_count}d</Badge>
                  </div>
                  <p className="text-xs text-[#777873]">{formatDate(lv.start_date)} – {formatDate(lv.end_date)}</p>
                  <p className="text-xs text-[#29291F] dark:text-[#f1f3f2]">{lv.reason}</p>
                  {lv.approval_comments && <p className="text-xs font-medium text-[#399B72]">Approved note: {lv.approval_comments}</p>}
                  {lv.rejection_reason && <p className="text-xs font-medium text-[#E45A5A]">Reason: {lv.rejection_reason}</p>}
                </div>
                {lv.status === "Pending" && (
                  <Button size="xs" variant="outline" onClick={() => handleCancelLeave(lv)}>Cancel</Button>
                )}
              </div>
            ))}
          </Card>
        )
      ) : tab === "approvals" ? (
        pendingApprovals.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="No pending approvals" description="All employee leave requests have been reviewed." />
        ) : (
          <Card className="divide-y divide-[#E3E5E4] p-0 dark:divide-[#323734]">
            {pendingApprovals.map((lv) => (
              <div key={lv.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#29291F] dark:text-white">{lv.profile?.full_name || lv.profile?.email}</p>
                  <p className="text-xs text-[#777873]">
                    {lv.leave_type} · {lv.duration_type} ({lv.days_count}d) · {formatDate(lv.start_date)} – {formatDate(lv.end_date)}
                  </p>
                  <p className="text-xs text-[#29291F] dark:text-[#f1f3f2]">{lv.reason}</p>
                </div>
                {lv.user_id !== userId ? (
                  <div className="flex shrink-0 gap-2">
                    <Button size="xs" onClick={() => { setReviewTarget({ row: lv, action: "Approved" }); setReviewComments(""); }}>Approve</Button>
                    <Button size="xs" variant="danger" onClick={() => { setReviewTarget({ row: lv, action: "Rejected" }); setReviewComments(""); }}>Reject</Button>
                  </div>
                ) : (
                  <Badge>Own Request</Badge>
                )}
              </div>
            ))}
          </Card>
        )
      ) : tab === "holidays" ? (
        <div className="space-y-3">
          {isHolidayAdmin && (
            <div className="flex flex-wrap gap-2">
              <Button size="xs" variant="outline" onClick={copyPrevYearHolidays} leftIcon={<Copy className="h-3.5 w-3.5" />}>
                Copy Previous Year
              </Button>
              <Button size="xs" variant="outline" onClick={exportHolidays} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Export CSV
              </Button>
            </div>
          )}
          {holidays.length === 0 ? (
            <EmptyState icon={<CalendarDays className="h-6 w-6" />} title="No company holidays yet" description="Admin and HR can publish holidays to the shared calendar." />
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                    <tr>
                      <th className="p-3.5">Holiday</th>
                      <th className="p-3.5">Dates</th>
                      <th className="p-3.5">Type</th>
                      <th className="p-3.5">Status</th>
                      {isHolidayAdmin && <th className="p-3.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                    {holidays.map((h) => (
                      <tr key={h.id}>
                        <td className="p-3.5">
                          <p className="font-semibold text-[#29291F] dark:text-white">{h.holiday_name}</p>
                          {h.description && <p className="text-xs text-[#777873]">{h.description}</p>}
                        </td>
                        <td className="p-3.5 text-xs text-[#777873]">
                          {formatDate(h.start_date)}{h.end_date !== h.start_date ? ` – ${formatDate(h.end_date)}` : ""}
                        </td>
                        <td className="p-3.5 text-xs"><Badge variant={h.holiday_type === "Optional Holiday" ? "neutral" : "primary"}>{h.holiday_type}</Badge></td>
                        <td className="p-3.5 text-xs"><Badge variant={h.is_published ? "success" : "warning"}>{h.is_published ? "Published" : "Draft"}</Badge></td>
                        {isHolidayAdmin && (
                          <td className="p-3.5">
                            <div className="flex justify-end gap-1.5">
                              <button type="button" onClick={() => togglePublishHoliday(h)} title={h.is_published ? "Unpublish" : "Publish"} className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817]">
                                {h.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button type="button" onClick={() => openHolidayEdit(h)} title="Edit" className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817]">
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => setDeleteHolidayTarget(h)} title="Delete" className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white text-[#E45A5A] hover:bg-[#E45A5A]/12 dark:border-[#323734] dark:bg-[#161817]">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LEAVE_TYPES.map((lt) => {
            const b = balances.find((x) => x.leave_type === lt);
            const allocated = b ? Number(b.allocated_days) : 12;
            const used = b ? Number(b.used_days) : 0;
            const remaining = Math.max(0, allocated - used);
            const pct = Math.min(100, (used / Math.max(1, allocated)) * 100);
            return (
              <Card key={lt} className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-[#29291F] dark:text-white">{lt}</p>
                  <Badge variant="success">{remaining} left</Badge>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDEDEA] dark:bg-[#282c2a]">
                  <div className="h-full rounded-full bg-[#FA4548]" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-xs text-[#777873]">{used} used of {allocated} days ({new Date().getFullYear()})</p>
              </Card>
            );
          })}
        </div>
      )}

      {/* Apply Leave Modal */}
      <Modal isOpen={isLeaveOpen} onClose={() => setIsLeaveOpen(false)} title="Apply for Leave">
        <form onSubmit={handleApplyLeave} className="space-y-4">
          {holidayOverlap.length > 0 && (
            <div className="flex items-start gap-2 rounded-[14px] bg-[#E9A23B]/15 p-3 text-xs text-[#9c6313]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Overlaps with Company Holiday</p>
                <p>{holidayOverlap.map((h) => h.holiday_name).join(", ")} — holidays are not counted as leave days.</p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Leave Type" value={leaveType} onChange={(e) => setLeaveType(e.target.value)} options={LEAVE_TYPES.map((t) => ({ label: t, value: t }))} />
            <Select label="Duration" value={durationType} onChange={(e) => setDurationType(e.target.value)} options={DURATION_TYPES.map((d) => ({ label: d, value: d }))} />
            <Input label="From Date" type="date" required value={fromDate} onChange={(e) => { setFromDate(e.target.value); if (toDate < e.target.value) setToDate(e.target.value); }} />
            <Input label="To Date" type="date" required value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="rounded-[14px] bg-[#EDEDEA]/70 px-4 py-2.5 text-xs font-semibold text-[#29291F] dark:bg-[#282c2a] dark:text-white">
            Working leave days calculated: <span className="text-[#FA4548]">{calculatedDays} day(s)</span>
          </div>
          <Textarea label="Reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsLeaveOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Submit Leave Request</Button>
          </div>
        </form>
      </Modal>

      {/* Holiday Form Modal (Admin/HR) */}
      <Modal isOpen={isHolidayOpen} onClose={() => setIsHolidayOpen(false)} title={editingHoliday ? "Edit Company Holiday" : "Add Company Holiday"}>
        <form onSubmit={handleSaveHoliday} className="space-y-4">
          <Input label="Holiday Name" required value={hName} onChange={(e) => setHName(e.target.value)} placeholder="e.g. Pongal / Independence Day" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Start Date" type="date" required value={hStart} onChange={(e) => setHStart(e.target.value)} />
            <Input label="End Date (optional)" type="date" value={hEnd} onChange={(e) => setHEnd(e.target.value)} />
            <Select label="Holiday Type" value={hType} onChange={(e) => setHType(e.target.value)} options={HOLIDAY_TYPES.map((t) => ({ label: t, value: t }))} />
            <Input label="Department (optional)" value={hDept} onChange={(e) => setHDept(e.target.value)} />
            <Input label="Location (optional)" value={hLoc} onChange={(e) => setHLoc(e.target.value)} />
            <Input label="Applicable Scope" value={hScope} onChange={(e) => setHScope(e.target.value)} />
          </div>
          <Textarea label="Description" rows={2} value={hDesc} onChange={(e) => setHDesc(e.target.value)} />
          <label className="flex items-center gap-2 text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
            <input type="checkbox" checked={hPublished} onChange={(e) => setHPublished(e.target.checked)} />
            Publish immediately to all employees
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsHolidayOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>{editingHoliday ? "Save Changes" : "Save Holiday"}</Button>
          </div>
        </form>
      </Modal>

      {/* Approve / Reject Modal */}
      <Modal isOpen={reviewTarget !== null} onClose={() => setReviewTarget(null)} title={`${reviewTarget?.action} Leave Request`} size="sm">
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <p className="text-xs text-[#777873]">
            {reviewTarget?.row.profile?.full_name} · {reviewTarget?.row.leave_type} ({reviewTarget?.row.days_count}d)
          </p>
          <Textarea
            label={reviewTarget?.action === "Rejected" ? "Rejection Reason" : "Approval Comments (optional)"}
            required={reviewTarget?.action === "Rejected"}
            rows={3}
            value={reviewComments}
            onChange={(e) => setReviewComments(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewTarget(null)}>Cancel</Button>
            <Button type="submit" variant={reviewTarget?.action === "Rejected" ? "danger" : "primary"} isLoading={isSaving}>
              Confirm {reviewTarget?.action}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Calendar Event Detail Modal */}
      <Modal isOpen={selectedEvent !== null} onClose={() => setSelectedEvent(null)} title={selectedEvent?.title || ""} size="sm">
        {selectedEvent && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <span className={`rounded-[10px] px-2.5 py-1 text-[11px] font-semibold ${eventChipClass(selectedEvent.kind)}`}>
                {selectedEvent.status}
              </span>
              <span className="text-[#777873]">{selectedEvent.subtitle}</span>
            </div>
            <p className="font-semibold text-[#29291F] dark:text-white">
              {formatDate(selectedEvent.start)}{selectedEvent.end !== selectedEvent.start ? ` – ${formatDate(selectedEvent.end)}` : ""}
            </p>
            {selectedEvent.description && <p className="text-[#777873]">{selectedEvent.description}</p>}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteHolidayTarget !== null}
        onClose={() => setDeleteHolidayTarget(null)}
        onConfirm={confirmDeleteHoliday}
        title="Delete Company Holiday"
        description={deleteHolidayTarget ? `Remove "${deleteHolidayTarget.holiday_name}" from the company holiday calendar?` : ""}
        confirmLabel="Delete Holiday"
        isLoading={isSaving}
      />
    </>
  );
}
