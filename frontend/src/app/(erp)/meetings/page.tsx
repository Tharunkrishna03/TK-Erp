"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Calendar, FileText, MapPin, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { logLeadActivity } from "@/lib/audit";
import { MEETING_OUTCOMES, MEETING_STATUSES, MEETING_TYPES } from "@/lib/constants";
import { formatDate, todayIso } from "@/lib/utils";
import type { Lead, Meeting, UserProfile } from "@/lib/types";
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function MeetingsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [search, setSearch] = useState("");
  const [leads, setLeads] = useState<Pick<Lead, "id" | "business_name" | "contact_person">[]>([]);

  const filteredMeetings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter(
      (m) =>
        (m.title || "").toLowerCase().includes(q) ||
        (m.business_name || "").toLowerCase().includes(q) ||
        (m.contact_person || "").toLowerCase().includes(q) ||
        (m.status || "").toLowerCase().includes(q)
    );
  }, [meetings, search]);

  const pg = usePaginatedList(filteredMeetings, 9);
  const [users, setUsers] = useState<Pick<UserProfile, "id" | "full_name">[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Meeting | null>(null);
  const [leadId, setLeadId] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [title, setTitle] = useState("");
  const [meetingType, setMeetingType] = useState("Online Meeting");
  const [meetingDate, setMeetingDate] = useState(todayIso());
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("11:30");
  const [location, setLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [agenda, setAgenda] = useState("");
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState("");
  const [status, setStatus] = useState("Scheduled");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [mRes, lRes, uRes] = await Promise.all([
        supabase.from("meetings").select("*, assignee:profiles!meetings_assigned_to_fkey(id, full_name)").order("meeting_date", { ascending: false }),
        supabase.from("leads").select("id, business_name, contact_person").eq("is_deleted", false).order("business_name"),
        supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      if (mRes.error) throw mRes.error;
      setMeetings((mRes.data ?? []) as unknown as Meeting[]);
      setLeads((lRes.data ?? []) as Pick<Lead, "id" | "business_name" | "contact_person">[]);
      setUsers((uRes.data ?? []) as Pick<UserProfile, "id" | "full_name">[]);
    } catch (err) {
      showToast("Failed to load meetings", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Workflow handoff: /meetings?lead=<id>
  useEffect(() => {
    if (typeof window === "undefined" || leads.length === 0) return;
    const paramLead = new URLSearchParams(window.location.search).get("lead");
    if (!paramLead) return;
    const found = leads.find((l) => l.id === paramLead);
    if (found) {
      setEditing(null);
      setLeadId(found.id);
      setBusinessName(found.business_name);
      setContactPerson(found.contact_person || "");
      setTitle(`Website Discussion - ${found.business_name}`);
      setMeetingType("Online Meeting");
      setMeetingDate(todayIso());
      setStartTime("11:00");
      setEndTime("11:30");
      setAssignedTo(userId || "");
      setStatus("Scheduled");
      setIsModalOpen(true);
      window.history.replaceState({}, "", "/meetings");
    }
  }, [leads, userId]);

  const openCreate = () => {
    setEditing(null);
    setLeadId("");
    setBusinessName("");
    setContactPerson("");
    setTitle("");
    setMeetingType("Online Meeting");
    setMeetingDate(todayIso());
    setStartTime("11:00");
    setEndTime("11:30");
    setLocation("");
    setMeetingLink("");
    setAssignedTo(userId || "");
    setAgenda("");
    setNotes("");
    setOutcome("");
    setStatus("Scheduled");
    setIsModalOpen(true);
  };

  const openEdit = (m: Meeting) => {
    setEditing(m);
    setLeadId(m.lead_id || "");
    setBusinessName(m.business_name);
    setContactPerson(m.contact_person || "");
    setTitle(m.title);
    setMeetingType(m.meeting_type);
    setMeetingDate(m.meeting_date);
    setStartTime(m.start_time?.slice(0, 5) || "11:00");
    setEndTime(m.end_time?.slice(0, 5) || "11:30");
    setLocation(m.location || "");
    setMeetingLink(m.meeting_link || "");
    setAssignedTo(m.assigned_to || "");
    setAgenda(m.agenda || "");
    setNotes(m.notes || "");
    setOutcome(m.outcome || "");
    setStatus(m.status);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !title.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        lead_id: leadId || null,
        business_name: businessName.trim(),
        contact_person: contactPerson.trim() || null,
        title: title.trim(),
        meeting_type: meetingType,
        meeting_date: meetingDate,
        start_time: startTime,
        end_time: endTime || null,
        location: location.trim() || null,
        meeting_link: meetingLink.trim() || null,
        assigned_to: assignedTo || null,
        agenda: agenda.trim() || null,
        notes: notes.trim() || null,
        outcome: outcome || null,
        status,
      };
      if (editing) {
        const { error } = await supabase.from("meetings").update(payload).eq("id", editing.id);
        if (error) throw error;
        showToast("Meeting updated", payload.title, "success");
      } else {
        const { error } = await supabase.from("meetings").insert({ ...payload, created_by: userId });
        if (error) throw error;
        if (leadId) {
          await supabase.from("leads").update({ status: "Meeting Scheduled" }).eq("id", leadId);
          await logLeadActivity({ lead_id: leadId, activity_type: "meeting_scheduled", summary: `Meeting scheduled: ${payload.title} on ${meetingDate}` });
        }
        showToast("Meeting scheduled", payload.title, "success");
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Meeting Management"
        description="Schedule client discussions, track outcomes, and move straight to quotation."
        actions={
          can("meetings", "create") ? (
            <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Schedule Meeting
            </Button>
          ) : undefined
        }
      />

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search meeting, business, status..." />
      {isLoading ? (
        <LoadingState label="Loading meetings..." />
      ) : filteredMeetings.length === 0 ? (
        <EmptyState icon={<Calendar className="h-6 w-6" />} title="No meetings found" description="Book a discovery call or in-person visit with an interested lead." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pg.paginatedItems.map((m) => (
            <Card key={m.id} className="erp-card-hover flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#29291F] dark:text-white">{m.title}</h3>
                    <p className="text-xs font-medium text-[#FA4548]">{m.business_name}</p>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
                <div className="space-y-1 text-xs text-[#777873]">
                  <p className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{formatDate(m.meeting_date)} · {m.start_time?.slice(0, 5)}</p>
                  <p className="flex items-center gap-1.5">
                    {m.meeting_type === "Online Meeting" ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                    {m.meeting_type}{m.location ? ` · ${m.location}` : ""}
                  </p>
                  {m.outcome && <p className="font-semibold text-[#399B72] dark:text-emerald-400">Outcome: {m.outcome}</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[#E3E5E4] pt-3 dark:border-[#323734]">
                {can("meetings", "edit") && <Button size="xs" variant="outline" onClick={() => openEdit(m)}>Edit / Outcome</Button>}
                <Link href={`/quotations?meeting=${m.id}`}>
                  <Button size="xs" variant="primary" leftIcon={<FileText className="h-3.5 w-3.5" />}>Create Quotation</Button>
                </Link>
              </div>
            </Card>
          ))}
          </div>
          <Card className="overflow-hidden p-0">
            <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} pageSizeOptions={[9, 18, 36]} />
          </Card>
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editing ? "Update Meeting" : "Schedule Meeting"} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Link Lead (optional)"
              placeholder="Select a lead"
              value={leadId}
              onChange={(e) => {
                setLeadId(e.target.value);
                const found = leads.find((l) => l.id === e.target.value);
                if (found) {
                  setBusinessName(found.business_name);
                  setContactPerson(found.contact_person || "");
                  if (!title) setTitle(`Website Discussion - ${found.business_name}`);
                }
              }}
              options={leads.map((l) => ({ label: l.business_name, value: l.id }))}
            />
            <Input label="Business Name" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
            <Input label="Meeting Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input label="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            <Select label="Meeting Type" value={meetingType} onChange={(e) => setMeetingType(e.target.value)} options={MEETING_TYPES.map((t) => ({ label: t, value: t }))} />
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={MEETING_STATUSES.map((s) => ({ label: s, value: s }))} />
            <Input label="Date" type="date" required value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <Input label="Start" type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              <Input label="End" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
            <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            <Input label="Meeting Link" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="https://meet.google.com/..." />
            <Select label="Assigned To" placeholder="Select employee" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} options={users.map((u) => ({ label: u.full_name, value: u.id }))} />
            <Select label="Outcome" placeholder="Pending" value={outcome} onChange={(e) => setOutcome(e.target.value)} options={MEETING_OUTCOMES.map((o) => ({ label: o, value: o }))} />
          </div>
          <Textarea label="Agenda" rows={2} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
          <Textarea label="Meeting Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>{editing ? "Save Changes" : "Schedule Meeting"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
