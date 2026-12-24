"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarOff, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { LEAVE_TYPES } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { LeaveRequest } from "@/lib/types";
import { Button, Card, EmptyState, Input, LoadingState, Modal, PageHeader, Select, StatusBadge, Textarea } from "@/components/ui";

export default function LeavesPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("leave_requests")
        .select("*, profile:profiles!leave_requests_user_id_fkey(id, full_name, email)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setLeaves((data ?? []) as unknown as LeaveRequest[]);
    } catch (err) {
      showToast("Failed to load leaves", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || !reason.trim()) return;
    const days = Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1);
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("leave_requests").insert({
        user_id: userId,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        days_count: days,
        reason: reason.trim(),
        status: "Pending",
      });
      if (error) throw error;
      showToast("Leave requested", `${days} day(s) submitted for approval.`, "success");
      setIsOpen(false);
      setReason("");
      await loadData();
    } catch (err) {
      showToast("Submit failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const reviewLeave = async (id: string, status: "Approved" | "Rejected") => {
    const supabase = createClient();
    const { error } = await supabase.from("leave_requests").update({ status, reviewed_by: userId, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (error) { showToast("Update failed", error.message, "error"); return; }
    showToast(`Leave ${status}`, undefined, "success");
    await loadData();
  };

  return (
    <>
      <PageHeader
        title="Leave Management"
        description="Submit leave requests and manage HR approvals."
        actions={<Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Request Leave</Button>}
      />

      {isLoading ? (
        <LoadingState label="Loading leave requests..." />
      ) : leaves.length === 0 ? (
        <EmptyState icon={<CalendarOff className="h-6 w-6" />} title="No leave requests" description="Submitted leave requests will appear here." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Type</th>
                  <th className="p-3.5">Dates</th>
                  <th className="p-3.5">Reason</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {leaves.map((lv) => (
                  <tr key={lv.id}>
                    <td className="p-3.5 text-xs font-semibold">{lv.profile?.full_name || lv.profile?.email}</td>
                    <td className="p-3.5 text-xs">{lv.leave_type} ({lv.days_count}d)</td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(lv.start_date)} – {formatDate(lv.end_date)}</td>
                    <td className="p-3.5 text-xs max-w-xs truncate">{lv.reason}</td>
                    <td className="p-3.5"><StatusBadge status={lv.status} /></td>
                    <td className="p-3.5 text-right">
                      {lv.status === "Pending" && can("leaves", "approve") && (
                        <div className="flex justify-end gap-1.5">
                          <Button size="xs" onClick={() => reviewLeave(lv.id, "Approved")}>Approve</Button>
                          <Button size="xs" variant="danger" onClick={() => reviewLeave(lv.id, "Rejected")}>Reject</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Request Leave">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Leave Type" value={leaveType} onChange={(e) => setLeaveType(e.target.value)} options={LEAVE_TYPES.map((t) => ({ label: t, value: t }))} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Start Date" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <Input label="End Date" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <Textarea label="Reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Submit Request</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
