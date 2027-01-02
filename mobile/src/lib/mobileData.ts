/**
 * Unified mobile data access layer.
 * Calls the Django REST API first, and seamlessly falls back to RLS-enforced
 * direct Supabase queries (with the logged-in user's JWT) if Django returns 5xx
 * or is temporarily unreachable. Zero secret keys are ever used.
 */
import { apiRequest } from "./api";
import { supabase } from "./supabase";

export interface AttendanceRow {
  id: string;
  attendance_date: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  working_hours: number;
  status: string;
  is_late: boolean;
}

export interface TaskRow {
  id: string;
  title: string;
  project_name?: string;
  due_date?: string | null;
  priority: string;
  status: string;
  progress_percentage: number;
}

export interface HolidayRow {
  id: string;
  holiday_name: string;
  start_date: string;
  end_date: string;
  holiday_type: string;
}

export interface LeaveRow {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  duration_type?: string;
  days_count: number;
  status: string;
  reason: string;
  approval_comments?: string | null;
  rejection_reason?: string | null;
}

export interface BalanceRow {
  leave_type: string;
  allocated_days: number;
  used_days: number;
  remaining_days: number;
  year: number;
}

export interface NotificationRow {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface InternMeResponse {
  intern: {
    id: string;
    intern_code: string;
    program_title?: string | null;
    duration_label?: string | null;
    domain?: string | null;
    mentor_name?: string | null;
    mentor_email?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    progress_percentage: number;
    status: string;
  } | null;
  evaluation: {
    final_score: number;
    feedback?: string | null;
    evaluated_at: string;
  } | null;
  certificate: {
    certificate_number: string;
    issue_date: string;
  } | null;
}

async function withFallback<T>(apiFn: () => Promise<T>, fallbackFn: () => Promise<T>): Promise<T> {
  try {
    return await apiFn();
  } catch {
    return await fallbackFn();
  }
}

export async function fetchMyAttendance(userId: string | null): Promise<AttendanceRow[]> {
  return withFallback(
    () => apiRequest<AttendanceRow[]>("/api/attendance/my/"),
    async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("attendance")
        .select("id, attendance_date, check_in_at, check_out_at, working_hours, status, is_late")
        .eq("user_id", userId)
        .order("attendance_date", { ascending: false })
        .limit(60);
      if (error) throw new Error(error.message);
      return (data ?? []) as AttendanceRow[];
    }
  );
}

export async function checkInToday(): Promise<unknown> {
  return withFallback(
    () => apiRequest("/api/attendance/check-in/", { method: "POST", body: JSON.stringify({ status: "Present" }) }),
    async () => {
      const { data, error } = await supabase.rpc("attendance_check_in", { p_status: "Present", p_notes: null });
      if (error) throw new Error(error.message);
      return data;
    }
  );
}

export async function checkOutToday(): Promise<unknown> {
  return withFallback(
    () => apiRequest("/api/attendance/check-out/", { method: "POST", body: JSON.stringify({ break_minutes: 0 }) }),
    async () => {
      const { data, error } = await supabase.rpc("attendance_check_out", { p_break_minutes: 0, p_notes: null });
      if (error) throw new Error(error.message);
      return data;
    }
  );
}

export async function fetchMyTasks(userId: string | null): Promise<TaskRow[]> {
  return withFallback(
    () => apiRequest<TaskRow[]>("/api/tasks/my/"),
    async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("project_tasks")
        .select("id, title, due_date, priority, status, progress_percentage, project:projects(name)")
        .eq("assigned_to", userId)
        .order("due_date", { ascending: true })
        .limit(100);
      if (error) throw new Error(error.message);
      return ((data ?? []) as unknown as Array<TaskRow & { project?: { name?: string } | null }>).map((t) => ({
        id: t.id,
        title: t.title,
        project_name: t.project?.name || "Project",
        due_date: t.due_date,
        priority: t.priority,
        status: t.status,
        progress_percentage: t.progress_percentage,
      }));
    }
  );
}

export async function updateMyTaskStatus(id: string, status: string): Promise<unknown> {
  return withFallback(
    () => apiRequest(`/api/tasks/${id}/status/`, { method: "PATCH", body: JSON.stringify({ status }) }),
    async () => {
      const patch: Record<string, unknown> = { status };
      if (status === "Completed") patch.progress_percentage = 100;
      const { error } = await supabase.from("project_tasks").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
  );
}

export async function fetchMyLeaves(userId: string | null): Promise<LeaveRow[]> {
  return withFallback(
    () => apiRequest<LeaveRow[]>("/api/leaves/my/"),
    async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("leave_requests")
        .select("id, leave_type, start_date, end_date, duration_type, days_count, status, reason, approval_comments, rejection_reason")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return (data ?? []) as LeaveRow[];
    }
  );
}

export async function fetchMyLeaveBalances(userId: string | null): Promise<BalanceRow[]> {
  return withFallback(
    () => apiRequest<BalanceRow[]>("/api/leaves/balance/"),
    async () => {
      if (!userId) return [];
      const year = new Date().getFullYear();
      const { data, error } = await supabase
        .from("leave_balances")
        .select("leave_type, allocated_days, used_days, remaining_days, year")
        .eq("user_id", userId)
        .eq("year", year)
        .order("leave_type");
      if (error) throw new Error(error.message);
      return (data ?? []) as BalanceRow[];
    }
  );
}

export async function applyMyLeave(
  userId: string | null,
  payload: {
    leave_type: string;
    duration_type: string;
    start_date: string;
    end_date: string;
    reason: string;
  }
): Promise<LeaveRow> {
  return withFallback(
    () =>
      apiRequest<LeaveRow>("/api/leaves/apply/", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    async () => {
      if (!userId) throw new Error("Not signed in.");
      const days =
        payload.duration_type !== "Full Day"
          ? 0.5
          : Math.max(
              1,
              Math.round(
                (new Date(payload.end_date).getTime() - new Date(payload.start_date).getTime()) /
                  86400000
              ) + 1
            );
      const { data, error } = await supabase
        .from("leave_requests")
        .insert({
          user_id: userId,
          leave_type: payload.leave_type,
          duration_type: payload.duration_type,
          start_date: payload.start_date,
          end_date: payload.end_date,
          days_count: days,
          reason: payload.reason,
          status: "Pending",
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as LeaveRow;
    }
  );
}

export async function cancelMyLeave(id: string): Promise<unknown> {
  return withFallback(
    () => apiRequest(`/api/leaves/${id}/cancel/`, { method: "POST" }),
    async () => {
      const { error } = await supabase
        .from("leave_requests")
        .update({ status: "Cancelled" })
        .eq("id", id)
        .eq("status", "Pending");
      if (error) throw new Error(error.message);
      return { ok: true };
    }
  );
}

export async function fetchPublishedHolidays(): Promise<HolidayRow[]> {
  return withFallback(
    () => apiRequest<HolidayRow[]>("/api/company-holidays/"),
    async () => {
      const { data, error } = await supabase
        .from("company_holidays")
        .select("id, holiday_name, start_date, end_date, holiday_type")
        .eq("is_published", true)
        .eq("status", "Active")
        .order("start_date", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as HolidayRow[];
    }
  );
}

export async function fetchMyNotifications(userId: string | null): Promise<NotificationRow[]> {
  return withFallback(
    async () => {
      const res = await apiRequest<NotificationRow[] | { results?: NotificationRow[] }>("/api/notifications/");
      return Array.isArray(res) ? res : res?.results ?? [];
    },
    async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("notifications")
        .select("id, title, message, is_read, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw new Error(error.message);
      return (data ?? []) as NotificationRow[];
    }
  );
}

export async function markNotificationRead(id: string): Promise<unknown> {
  return withFallback(
    () => apiRequest(`/api/notifications/${id}/read/`, { method: "PATCH" }),
    async () => {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
  );
}

export async function fetchMyInternship(userId: string | null): Promise<InternMeResponse> {
  return withFallback(
    () => apiRequest<InternMeResponse>("/api/internships/me/"),
    async () => {
      if (!userId) return { intern: null, evaluation: null, certificate: null };
      const { data: ip, error } = await supabase
        .from("intern_profiles")
        .select("id, intern_code, start_date, end_date, progress_percentage, status, program:internship_programs(title, duration_label, domain), mentor:profiles!intern_profiles_mentor_id_fkey(full_name, email)")
        .eq("profile_id", userId)
        .maybeSingle();
      if (error || !ip) return { intern: null, evaluation: null, certificate: null };

      const row = ip as unknown as {
        id: string;
        intern_code: string;
        start_date?: string | null;
        end_date?: string | null;
        progress_percentage: number;
        status: string;
        program?: { title?: string; duration_label?: string; domain?: string } | null;
        mentor?: { full_name?: string; email?: string } | null;
      };

      const [{ data: ev }, { data: cert }] = await Promise.all([
        supabase.from("internship_evaluations").select("final_score, feedback, evaluated_at").eq("intern_id", row.id).order("evaluated_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("internship_certificates").select("certificate_number, issue_date").eq("intern_id", row.id).limit(1).maybeSingle(),
      ]);

      return {
        intern: {
          id: row.id,
          intern_code: row.intern_code,
          program_title: row.program?.title ?? null,
          duration_label: row.program?.duration_label ?? null,
          domain: row.program?.domain ?? null,
          mentor_name: row.mentor?.full_name ?? null,
          mentor_email: row.mentor?.email ?? null,
          start_date: row.start_date ?? null,
          end_date: row.end_date ?? null,
          progress_percentage: row.progress_percentage,
          status: row.status,
        },
        evaluation: ev ?? null,
        certificate: cert ?? null,
      };
    }
  );
}
