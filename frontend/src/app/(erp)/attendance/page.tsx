"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, LogIn, LogOut, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { exportToCsv, formatDate, formatDateTime, todayIso } from "@/lib/utils";
import type { AttendanceRecord } from "@/lib/types";
import { Button, Card, EmptyState, LoadingState, PageHeader, StatusBadge } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function AttendancePage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [search, setSearch] = useState("");
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        (r.profile?.full_name || "").toLowerCase().includes(q) ||
        (r.profile?.email || "").toLowerCase().includes(q) ||
        (r.attendance_date || "").toLowerCase().includes(q) ||
        (r.status || "").toLowerCase().includes(q)
    );
  }, [records, search]);

  const pg = usePaginatedList(filteredRecords, 15);
  const [isLoading, setIsLoading] = useState(true);
  const [isActing, setIsActing] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("attendance")
        .select("*, profile:profiles!attendance_user_id_fkey(id, full_name, email, designation, department)")
        .order("attendance_date", { ascending: false })
        .limit(100);
      if (error) throw error;
      const list = (data ?? []) as unknown as AttendanceRecord[];
      setRecords(list);
      const today = todayIso();
      setTodayRecord(list.find((r) => r.user_id === userId && r.attendance_date === today) ?? null);
    } catch (err) {
      showToast("Failed to load attendance", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckIn = async () => {
    setIsActing(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("attendance_check_in", { p_status: "Present", p_notes: null });
      if (error) throw error;
      showToast("Checked in!", "Server timestamp recorded.", "success");
      await loadData();
    } catch (err) {
      showToast("Check-in failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsActing(false);
    }
  };

  const handleCheckOut = async () => {
    setIsActing(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("attendance_check_out", { p_break_minutes: 0, p_notes: null });
      if (error) throw error;
      showToast("Checked out!", "Working hours calculated automatically.", "success");
      await loadData();
    } catch (err) {
      showToast("Check-out failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsActing(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      "tk-erp-attendance",
      ["Date", "Employee", "Check In", "Check Out", "Hours", "Status", "Late"],
      records.map((r) => [r.attendance_date, r.profile?.full_name || r.profile?.email, r.check_in_at, r.check_out_at, r.working_hours, r.status, r.is_late ? "Yes" : "No"])
    );
  };

  return (
    <>
      <PageHeader
        title="Attendance Management"
        description="Server-verified check-in and check-out with automatic working hours."
        actions={
          <>
            {can("attendance", "export") && <Button size="sm" variant="outline" onClick={handleExport} leftIcon={<Download className="h-4 w-4" />}>Export CSV</Button>}
            {!todayRecord?.check_in_at && (
              <Button size="sm" onClick={handleCheckIn} isLoading={isActing} leftIcon={<LogIn className="h-4 w-4" />}>Check In</Button>
            )}
            {todayRecord?.check_in_at && !todayRecord?.check_out_at && (
              <Button size="sm" variant="secondary" onClick={handleCheckOut} isLoading={isActing} leftIcon={<LogOut className="h-4 w-4" />}>Check Out</Button>
            )}
          </>
        }
      />

      {todayRecord && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-[#E3E5E4] bg-[#EDEDEA]/70 dark:border-blue-900 dark:bg-blue-950/30">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#29291F] dark:text-blue-300">Today&apos;s Attendance</p>
            <p className="mt-1 text-sm text-[#29291F] dark:text-slate-200">
              In: <strong>{formatDateTime(todayRecord.check_in_at)}</strong> · Out: <strong>{formatDateTime(todayRecord.check_out_at)}</strong> · Hours: <strong>{todayRecord.working_hours}h</strong>
            </p>
          </div>
          <StatusBadge status={todayRecord.status} />
        </Card>
      )}

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search employee, date, status..." />
      {isLoading ? (
        <LoadingState label="Loading attendance..." />
      ) : filteredRecords.length === 0 ? (
        <EmptyState icon={<Clock className="h-6 w-6" />} title="No attendance records found" description="Click Check In to record today's attendance." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Check In</th>
                  <th className="p-3.5">Check Out</th>
                  <th className="p-3.5">Hours</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3.5 text-xs font-semibold">{formatDate(r.attendance_date)}</td>
                    <td className="p-3.5 text-xs">{r.profile?.full_name || r.profile?.email || "—"}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{r.check_in_at ? new Date(r.check_in_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"} {r.is_late && <span className="ml-1 text-[#E45A5A] font-semibold">(Late)</span>}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{r.check_out_at ? new Date(r.check_out_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                    <td className="p-3.5 text-xs font-semibold">{r.working_hours} hrs</td>
                    <td className="p-3.5"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} pageSizeOptions={[15, 30, 50]} />
        </Card>
      )}
    </>
  );
}
