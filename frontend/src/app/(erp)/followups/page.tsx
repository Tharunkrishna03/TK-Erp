"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, PhoneCall, CheckCircle2, Calendar, Clock, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { logLeadActivity } from "@/lib/audit";
import { CONTACT_METHODS } from "@/lib/constants";
import { formatDate, todayIso } from "@/lib/utils";
import type { Followup, Lead, UserProfile } from "@/lib/types";
import {
  Button,
  Card,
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
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

type Tab = "all" | "today" | "overdue" | "upcoming" | "completed";

export default function FollowupsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();

  const [followups, setFollowups] = useState<Followup[]>([]);
  const [leads, setLeads] = useState<Pick<Lead, "id" | "lead_code" | "business_name">[]>([]);
  const [users, setUsers] = useState<Pick<UserProfile, "id" | "full_name">[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [leadId, setLeadId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [followupDate, setFollowupDate] = useState(todayIso());
  const [followupTime, setFollowupTime] = useState("10:30");
  const [contactMethod, setContactMethod] = useState("Phone");
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [completeTarget, setCompleteTarget] = useState<Followup | null>(null);
  const [outcome, setOutcome] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [scheduleNext, setScheduleNext] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [fuRes, leadRes, userRes] = await Promise.all([
        supabase
          .from("followups")
          .select("*, lead:leads(id, lead_code, business_name, contact_person, mobile, website_status, status), assignee:profiles!followups_assigned_to_fkey(id, full_name)")
          .order("followup_date", { ascending: true }),
        supabase.from("leads").select("id, lead_code, business_name").eq("is_deleted", false).order("business_name"),
        supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      if (fuRes.error) throw fuRes.error;
      setFollowups((fuRes.data ?? []) as unknown as Followup[]);
      setLeads((leadRes.data ?? []) as Pick<Lead, "id" | "lead_code" | "business_name">[]);
      setUsers((userRes.data ?? []) as Pick<UserProfile, "id" | "full_name">[]);
    } catch (err) {
      showToast("Load failed", err instanceof Error ? err.message : "Database error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Workflow handoff: /followups?lead=<id>
  useEffect(() => {
    if (typeof window === "undefined" || leads.length === 0) return;
    const paramLead = new URLSearchParams(window.location.search).get("lead");
    if (!paramLead) return;
    const found = leads.find((l) => l.id === paramLead);
    if (found) {
      setLeadId(found.id);
      setIsCreateOpen(true);
      window.history.replaceState({}, "", "/followups");
    }
  }, [leads]);

  const today = todayIso();
  const counts = useMemo(() => ({
    total: followups.length,
    completed: followups.filter((f) => f.status === "Completed").length,
    today: followups.filter((f) => f.status === "Pending" && f.followup_date === today).length,
    overdue: followups.filter((f) => f.status === "Pending" && f.followup_date < today).length,
  }), [followups, today]);

  const filtered = useMemo(() => {
    let base = followups;
    if (activeTab === "today") base = followups.filter((f) => f.status === "Pending" && f.followup_date === today);
    else if (activeTab === "overdue") base = followups.filter((f) => f.status === "Pending" && f.followup_date < today);
    else if (activeTab === "upcoming") base = followups.filter((f) => f.status === "Pending" && f.followup_date > today);
    else if (activeTab === "completed") base = followups.filter((f) => f.status === "Completed");
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (f) =>
        (f.lead?.business_name || "").toLowerCase().includes(q) ||
        (f.contact_method || "").toLowerCase().includes(q) ||
        (f.purpose || "").toLowerCase().includes(q) ||
        (f.assignee?.full_name || "").toLowerCase().includes(q)
    );
  }, [followups, activeTab, today, search]);

  const pg = usePaginatedList(filtered, 10);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadId || !followupDate) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("followups").insert({
        lead_id: leadId,
        assigned_to: assignedTo || userId,
        followup_date: followupDate,
        followup_time: followupTime || null,
        contact_method: contactMethod,
        purpose: purpose.trim() || null,
        discussion_notes: notes.trim() || null,
        status: "Pending",
        created_by: userId,
      });
      if (error) throw error;
      await logLeadActivity({ lead_id: leadId, activity_type: "followup_scheduled", summary: `Follow-up scheduled for ${followupDate} via ${contactMethod}` });
      showToast("Follow-up scheduled", undefined, "success");
      setIsCreateOpen(false);
      setPurpose("");
      setNotes("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget || !outcome.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("followups")
        .update({
          status: "Completed",
          outcome: outcome.trim(),
          next_followup_date: scheduleNext && nextDate ? nextDate : null,
          completed_at: new Date().toISOString(),
        })
        .eq("id", completeTarget.id);
      if (error) throw error;

      // Never overwrite history — insert a new row for next follow-up
      if (scheduleNext && nextDate) {
        await supabase.from("followups").insert({
          lead_id: completeTarget.lead_id,
          assigned_to: completeTarget.assigned_to || userId,
          followup_date: nextDate,
          contact_method: completeTarget.contact_method,
          purpose: "Next follow-up",
          parent_followup_id: completeTarget.id,
          status: "Pending",
          created_by: userId,
        });
      }
      await logLeadActivity({ lead_id: completeTarget.lead_id, activity_type: "followup_completed", summary: `Follow-up completed: ${outcome.trim()}` });
      showToast("Follow-up completed", scheduleNext && nextDate ? "Next follow-up created." : undefined, "success");
      setCompleteTarget(null);
      setOutcome("");
      setNextDate("");
      setScheduleNext(false);
      await loadData();
    } catch (err) {
      showToast("Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Follow-up Management"
        description="Track every call, WhatsApp, email, and visit without losing history."
        actions={
          can("followups", "create") ? (
            <Button size="sm" onClick={() => setIsCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
              Schedule Follow-up
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button type="button" onClick={() => setActiveTab("all")} className="text-left">
          <KPICard title="Total Follow-ups" value={counts.total} icon={<PhoneCall className="h-5 w-5" />} accent="blue" />
        </button>
        <button type="button" onClick={() => setActiveTab("completed")} className="text-left">
          <KPICard title="Completed" value={counts.completed} icon={<CheckCircle2 className="h-5 w-5" />} accent="emerald" />
        </button>
        <button type="button" onClick={() => setActiveTab("today")} className="text-left">
          <KPICard title="Today's Follow-ups" value={counts.today} icon={<Clock className="h-5 w-5" />} accent="cyan" />
        </button>
        <button type="button" onClick={() => setActiveTab("overdue")} className="text-left">
          <KPICard title="Overdue" value={counts.overdue} icon={<AlertCircle className="h-5 w-5" />} accent="rose" />
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-[#E3E5E4] dark:border-[#323734]">
        {([
          { id: "all", label: "All Follow-ups" },
          { id: "today", label: "Today" },
          { id: "overdue", label: "Overdue" },
          { id: "upcoming", label: "Upcoming" },
          { id: "completed", label: "Completed" },
        ] as { id: Tab; label: string }[]).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === tab.id ? "border-[#FA4548] text-[#FA4548]" : "border-transparent text-[#777873] hover:text-[#29291F]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search business, method, purpose, assignee..." />
      {isLoading ? (
        <LoadingState label="Loading follow-ups..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<PhoneCall className="h-6 w-6" />} title="No follow-ups here" description="Schedule a follow-up to stay on top of your leads." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
            {pg.paginatedItems.map((fu) => {
              const isOverdue = fu.status === "Pending" && fu.followup_date < today;
              return (
                <div key={fu.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[#29291F] dark:text-white">{fu.lead?.business_name || "Lead"}</p>
                      <StatusBadge status={isOverdue ? "Overdue" : fu.status} />
                      <span className="text-xs text-[#777873]">{fu.contact_method}</span>
                    </div>
                    <p className="text-xs text-[#777873]">
                      {formatDate(fu.followup_date)}{fu.followup_time ? ` at ${fu.followup_time.slice(0, 5)}` : ""}
                      {fu.assignee?.full_name ? ` · Assigned: ${fu.assignee.full_name}` : ""}
                    </p>
                    {fu.purpose && <p className="text-xs text-[#29291F] dark:text-slate-300">Purpose: {fu.purpose}</p>}
                    {fu.outcome && <p className="text-xs font-medium text-[#399B72] dark:text-emerald-400">Result: {fu.outcome}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link href={`/meetings?lead=${fu.lead_id}`}>
                      <Button size="xs" variant="outline" leftIcon={<Calendar className="h-3.5 w-3.5" />}>Schedule Meeting</Button>
                    </Link>
                    {fu.status === "Pending" && can("followups", "edit") && (
                      <Button size="xs" onClick={() => setCompleteTarget(fu)}>Complete</Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Schedule Follow-up">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select label="Lead" required placeholder="Select a lead" value={leadId} onChange={(e) => setLeadId(e.target.value)} options={leads.map((l) => ({ label: `${l.business_name} (${l.lead_code})`, value: l.id }))} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Follow-up Date" type="date" required value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} />
            <Input label="Time" type="time" value={followupTime} onChange={(e) => setFollowupTime(e.target.value)} />
            <Select label="Contact Method" value={contactMethod} onChange={(e) => setContactMethod(e.target.value)} options={CONTACT_METHODS.map((m) => ({ label: m, value: m }))} />
            <Select label="Assign To" placeholder="Me" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} options={users.map((u) => ({ label: u.full_name, value: u.id }))} />
          </div>
          <Input label="Purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Demo website proposal" />
          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Follow-up</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={completeTarget !== null} onClose={() => setCompleteTarget(null)} title="Complete Follow-up" description={completeTarget?.lead?.business_name}>
        <form onSubmit={handleComplete} className="space-y-4">
          <Textarea label="Discussion Result" required rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What did the client say?" />
          <label className="flex items-center gap-2 text-sm font-medium text-[#29291F] dark:text-slate-300">
            <input type="checkbox" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
            Schedule next follow-up (preserves full history)
          </label>
          {scheduleNext && <Input label="Next Follow-up Date" type="date" required value={nextDate} onChange={(e) => setNextDate(e.target.value)} />}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCompleteTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Complete & Save</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
