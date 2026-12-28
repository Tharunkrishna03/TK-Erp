"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Download,
  Upload,
  Trash2,
  Pencil,
  Eye,
  AlertTriangle,
  Globe,
  PhoneCall,
  Calendar,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { logActivity, logLeadActivity } from "@/lib/audit";
import {
  BUSINESS_CATEGORIES,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  WEBSITE_STATUSES,
} from "@/lib/constants";
import { exportToCsv, formatDateTime } from "@/lib/utils";
import { ALL_INDIA_STATES, getCitiesForState } from "@/lib/india-locations";
import type { Lead, LeadActivity, UserProfile } from "@/lib/types";
import { PaginationBar, usePaginatedList } from "@/components/ui/TableToolbar";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";

const EMPTY_FORM = {
  business_name: "",
  contact_person: "",
  mobile: "",
  whatsapp: "",
  email: "",
  business_category: "",
  location: "",
  city: "",
  state: "",
  country: "India",
  google_maps_url: "",
  instagram_url: "",
  facebook_url: "",
  existing_website_url: "",
  business_description: "",
  lead_source: "",
  additional_notes: "",
  website_status: "No Website",
  priority: "Medium" as "High" | "Medium" | "Low",
  status: "New",
  assigned_to: "",
};

export default function LeadsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [users, setUsers] = useState<Pick<UserProfile, "id" | "full_name" | "email">[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterWebsite, setFilterWebsite] = useState("");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAssignee, setBulkAssignee] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [detailActivities, setDetailActivities] = useState<LeadActivity[]>([]);
  const [newNote, setNewNote] = useState("");

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [leadsRes, usersRes] = await Promise.all([
        supabase
          .from("leads")
          .select("*, assignee:profiles!leads_assigned_to_fkey(id, full_name, email)")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name, email").eq("is_active", true).order("full_name"),
      ]);
      if (leadsRes.error) throw leadsRes.error;
      setLeads((leadsRes.data ?? []) as unknown as Lead[]);
      setUsers((usersRes.data ?? []) as Pick<UserProfile, "id" | "full_name" | "email">[]);
    } catch (err) {
      showToast("Failed to load leads", err instanceof Error ? err.message : "Database error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setEditingLead(null);
      setForm(EMPTY_FORM);
      setIsModalOpen(true);
    }
    const q = params.get("search");
    if (q) setSearch(q);
  }, []);

  // Duplicate detection warning
  const duplicateMatches = useMemo(() => {
    const bName = form.business_name.trim().toLowerCase();
    const mobile = form.mobile.replace(/\D/g, "");
    const email = form.email.trim().toLowerCase();
    if (!bName && !mobile && !email) return [];
    return leads.filter((l) => {
      if (editingLead && l.id === editingLead.id) return false;
      const nameMatch = bName.length >= 3 && l.business_name.toLowerCase() === bName;
      const mobileMatch = mobile.length >= 7 && (l.mobile || "").replace(/\D/g, "") === mobile;
      const emailMatch = email.length >= 5 && (l.email || "").toLowerCase() === email;
      return nameMatch || mobileMatch || emailMatch;
    });
  }, [form.business_name, form.mobile, form.email, leads, editingLead]);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      const q = search.trim().toLowerCase();
      if (q && !`${l.business_name} ${l.lead_code} ${l.contact_person ?? ""} ${l.mobile ?? ""}`.toLowerCase().includes(q)) return false;
      if (filterCity && !(l.city ?? "").toLowerCase().includes(filterCity.toLowerCase())) return false;
      if (filterCategory && l.business_category !== filterCategory) return false;
      if (filterSource && l.lead_source !== filterSource) return false;
      if (filterStatus && l.status !== filterStatus) return false;
      if (filterWebsite && l.website_status !== filterWebsite) return false;
      return true;
    });
  }, [leads, search, filterCity, filterCategory, filterSource, filterStatus, filterWebsite]);

  const pg = usePaginatedList(filteredLeads, 15);

  const cities = useMemo(() => Array.from(new Set(leads.map((l) => l.city).filter(Boolean) as string[])), [leads]);

  const openCreate = () => {
    setEditingLead(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (lead: Lead) => {
    setEditingLead(lead);
    setForm({
      business_name: lead.business_name,
      contact_person: lead.contact_person || "",
      mobile: lead.mobile || "",
      whatsapp: lead.whatsapp || "",
      email: lead.email || "",
      business_category: lead.business_category || "",
      location: lead.location || "",
      city: lead.city || "",
      state: lead.state || "",
      country: lead.country || "India",
      google_maps_url: lead.google_maps_url || "",
      instagram_url: lead.instagram_url || "",
      facebook_url: lead.facebook_url || "",
      existing_website_url: lead.existing_website_url || "",
      business_description: lead.business_description || "",
      lead_source: lead.lead_source || "",
      additional_notes: lead.additional_notes || "",
      website_status: lead.website_status,
      priority: lead.priority,
      status: lead.status,
      assigned_to: lead.assigned_to || "",
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.business_name.trim()) {
      showToast("Business name required", "Please enter the business name.", "warning");
      return;
    }
    const mobileDigits = form.mobile.replace(/\D/g, "");
    if (!mobileDigits || mobileDigits.length < 10) {
      showToast("Valid mobile number required", "Enter a valid mobile number (at least 10 digits, numbers only).", "warning");
      return;
    }
    const whatsappDigits = form.whatsapp.replace(/\D/g, "");
    if (!whatsappDigits || whatsappDigits.length < 10) {
      showToast("Valid WhatsApp number required", "Enter a valid WhatsApp number (at least 10 digits, numbers only).", "warning");
      return;
    }
    if (!form.state.trim()) {
      showToast("State required", "Please enter or select a state.", "warning");
      return;
    }
    if (!form.city.trim()) {
      showToast("City required", "Please enter or select a city.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        business_name: form.business_name.trim(),
        contact_person: form.contact_person.trim() || null,
        mobile: form.mobile.trim() || null,
        whatsapp: form.whatsapp.trim() || null,
        email: form.email.trim() || null,
        business_category: form.business_category || null,
        location: form.location.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        country: form.country.trim() || "India",
        google_maps_url: form.google_maps_url.trim() || null,
        instagram_url: form.instagram_url.trim() || null,
        facebook_url: form.facebook_url.trim() || null,
        existing_website_url: form.existing_website_url.trim() || null,
        business_description: form.business_description.trim() || null,
        lead_source: form.lead_source || null,
        additional_notes: form.additional_notes.trim() || null,
        website_status: form.website_status,
        priority: form.priority,
        status: form.status,
        assigned_to: form.assigned_to || null,
      };

      if (editingLead) {
        const { error } = await supabase.from("leads").update(payload).eq("id", editingLead.id);
        if (error) throw error;
        await logLeadActivity({ lead_id: editingLead.id, activity_type: "updated", summary: `Lead updated (status: ${payload.status})` });
        await logActivity({ action: "update", module: "leads", record_id: editingLead.id, new_value: payload });
        showToast("Lead updated", payload.business_name, "success");
      } else {
        const { data, error } = await supabase
          .from("leads")
          .insert({ ...payload, created_by: userId })
          .select("id")
          .single();
        if (error) throw error;
        await logLeadActivity({ lead_id: data.id, activity_type: "created", summary: "Lead created" });
        await logActivity({ action: "create", module: "leads", record_id: data.id, new_value: payload });
        showToast("Lead added", payload.business_name, "success");
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Database error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (lead: Lead) => {
    setDeleteTarget(lead);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("leads")
        .update({ is_deleted: true, deleted_at: new Date().toISOString() })
        .eq("id", deleteTarget.id);
      if (error) throw error;
      await logActivity({ action: "delete", module: "leads", record_id: deleteTarget.id });
      showToast("Lead removed", deleteTarget.business_name, "success");
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast("Delete failed", err instanceof Error ? err.message : "Permission denied", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkAssign = async () => {
    if (!bulkAssignee || selectedIds.size === 0) return;
    try {
      const supabase = createClient();
      const ids = Array.from(selectedIds);
      const { error } = await supabase.from("leads").update({ assigned_to: bulkAssignee }).in("id", ids);
      if (error) throw error;
      showToast("Leads assigned", `${ids.length} lead(s) assigned.`, "success");
      setSelectedIds(new Set());
      setBulkAssignee("");
      await loadData();
    } catch (err) {
      showToast("Assign failed", err instanceof Error ? err.message : "Error", "error");
    }
  };

  const handleExport = () => {
    exportToCsv(
      "tk-erp-leads",
      ["Code", "Business Name", "Contact", "Mobile", "WhatsApp", "Email", "Category", "City", "Website Status", "Priority", "Status", "Source"],
      filteredLeads.map((l) => [l.lead_code, l.business_name, l.contact_person, l.mobile, l.whatsapp, l.email, l.business_category, l.city, l.website_status, l.priority, l.status, l.lead_source])
    );
    showToast("Exported CSV", `${filteredLeads.length} leads exported.`, "success");
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) throw new Error("CSV must have a header row and at least one data row.");
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, "_"));
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        const rec: Record<string, string> = {};
        headers.forEach((h, i) => { rec[h] = cols[i] ?? ""; });
        return {
          business_name: rec.business_name || rec.business || rec.company || "",
          contact_person: rec.contact_person || rec.name || null,
          mobile: rec.mobile || rec.phone || null,
          city: rec.city || null,
          business_category: rec.category || rec.business_category || null,
          website_status: WEBSITE_STATUSES.includes(rec.website_status as typeof WEBSITE_STATUSES[number]) ? rec.website_status : "No Website",
          lead_source: rec.source || rec.lead_source || "CSV Import",
          created_by: userId,
        };
      }).filter((r) => r.business_name);
      if (rows.length === 0) throw new Error("No valid rows with business_name found.");
      const supabase = createClient();
      const { error } = await supabase.from("leads").insert(rows);
      if (error) throw error;
      showToast("Import successful", `${rows.length} leads imported.`, "success");
      await loadData();
    } catch (err) {
      showToast("Import failed", err instanceof Error ? err.message : "Invalid CSV", "error");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openDetails = async (lead: Lead) => {
    setDetailLead(lead);
    setNewNote("");
    const supabase = createClient();
    const { data } = await supabase
      .from("lead_activities")
      .select("*, actor:profiles(full_name, email)")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: false });
    setDetailActivities((data ?? []) as unknown as LeadActivity[]);
  };

  const addLeadNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLead || !newNote.trim()) return;
    await logLeadActivity({ lead_id: detailLead.id, activity_type: "note", summary: newNote.trim() });
    setNewNote("");
    await openDetails(detailLead);
    showToast("Note added", undefined, "success");
  };

  const toggleAll = () => {
    if (selectedIds.size === filteredLeads.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(filteredLeads.map((l) => l.id)));
  };

  return (
    <>
      <PageHeader
        title="Lead Management"
        description="Capture local businesses quickly with essential contact details."
        actions={
          <>
            <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
            {can("leads", "create") && (
              <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload className="h-4 w-4" />}>
                Import CSV
              </Button>
            )}
            {can("leads", "export") && (
              <Button variant="outline" size="sm" onClick={handleExport} leftIcon={<Download className="h-4 w-4" />}>
                Export CSV
              </Button>
            )}
            {can("leads", "create") && (
              <Button size="sm" onClick={openCreate} aria-label="Add Lead" title="Add Lead" className="h-10 w-10 px-0">
                <Plus className="h-5 w-5" />
              </Button>
            )}
          </>
        }
      />

      {/* Search & Filters */}
      <Card className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A19D]" />
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); pg.setPage(1); }}
              placeholder="Search business name, code, phone..."
              className="w-full rounded-xl border border-[#E3E5E4] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#FA4548] focus:outline-none dark:border-[#323734] dark:bg-[#161817]"
            />
          </div>
          <Select placeholder="All Cities" value={filterCity} onChange={(e) => setFilterCity(e.target.value)} options={cities.map((c) => ({ label: c, value: c }))} />
          <Select placeholder="All Categories" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} options={BUSINESS_CATEGORIES.map((c) => ({ label: c, value: c }))} />
          <Select placeholder="All Website Status" value={filterWebsite} onChange={(e) => setFilterWebsite(e.target.value)} options={WEBSITE_STATUSES.map((s) => ({ label: s, value: s }))} />
          <Select placeholder="All Statuses" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} options={LEAD_STATUSES.map((s) => ({ label: s, value: s }))} />
        </div>
        {selectedIds.size > 0 && can("leads", "assign") && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#EDEDEA] px-4 py-2.5 text-xs dark:bg-blue-950/50">
            <span className="font-semibold text-[#29291F] dark:text-blue-200">{selectedIds.size} selected</span>
            <select value={bulkAssignee} onChange={(e) => setBulkAssignee(e.target.value)} className="rounded-lg border border-[#E3E5E4] bg-white px-2.5 py-1 text-xs">
              <option value="">Assign to employee...</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
            </select>
            <Button size="xs" onClick={handleBulkAssign}>Apply</Button>
          </div>
        )}
      </Card>

      {/* Table */}
      {isLoading ? (
        <LoadingState label="Loading leads..." />
      ) : filteredLeads.length === 0 ? (
        <EmptyState
          icon={<Globe className="h-6 w-6" />}
          title="No leads found"
          description="Start by adding a local business that needs a website. Only Business Name is required!"
          action={can("leads", "create") ? <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>Add First Lead</Button> : undefined}
        />
      ) : (
        <>
          {/* Mobile Lead Cards View (320px - 767px) */}
          <div className="space-y-3 md:hidden">
            {pg.paginatedItems.map((lead) => (
              <Card key={lead.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#29291F] dark:text-white">{lead.business_name}</p>
                    <p className="text-xs text-[#777873]">{lead.lead_code}{lead.city ? ` · ${lead.city}` : ""}</p>
                  </div>
                  <StatusBadge status={lead.priority} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={lead.website_status} />
                  <StatusBadge status={lead.status} />
                </div>
                <div className="text-xs text-[#777873]">
                  {lead.contact_person && <span>{lead.contact_person}</span>}
                  {lead.mobile && <span>{lead.contact_person ? " · " : ""}{lead.mobile}</span>}
                  <p className="mt-0.5">Assigned: <strong className="text-[#29291F] dark:text-white">{lead.assignee?.full_name || "Unassigned"}</strong></p>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-[#E3E5E4] pt-3">
                  <Button size="xs" variant="outline" onClick={() => openDetails(lead)}>Details</Button>
                  <Link href={`/followups?lead=${lead.id}`}><Button size="xs" variant="outline">Follow-up</Button></Link>
                  <Link href={`/meetings?lead=${lead.id}`}><Button size="xs" variant="outline">Meeting</Button></Link>
                  {can("leads", "edit") && <Button size="xs" variant="secondary" onClick={() => openEdit(lead)}>Edit</Button>}
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop Data Table (768px+) */}
          <Card className="hidden overflow-hidden p-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase tracking-wider text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5 w-10"><input type="checkbox" checked={selectedIds.size === filteredLeads.length && filteredLeads.length > 0} onChange={toggleAll} /></th>
                  <th className="p-3.5">Business</th>
                  <th className="p-3.5">Contact</th>
                  <th className="p-3.5">Website Status</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Priority</th>
                  <th className="p-3.5">Assigned</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(lead.id)}
                        onChange={() => {
                          const next = new Set(selectedIds);
                          if (next.has(lead.id)) next.delete(lead.id);
                          else next.add(lead.id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-[#29291F] dark:text-white">{lead.business_name}</p>
                      <p className="text-xs text-[#777873]">{lead.lead_code}{lead.city ? ` · ${lead.city}` : ""}{lead.business_category ? ` · ${lead.business_category}` : ""}</p>
                    </td>
                    <td className="p-3.5 text-xs text-[#777873] dark:text-slate-300">
                      <p>{lead.contact_person || "—"}</p>
                      <p className="text-[#A0A19D]">{lead.mobile || lead.email || ""}</p>
                    </td>
                    <td className="p-3.5"><StatusBadge status={lead.website_status} /></td>
                    <td className="p-3.5"><StatusBadge status={lead.status} /></td>
                    <td className="p-3.5"><StatusBadge status={lead.priority} /></td>
                    <td className="p-3.5 text-xs text-[#777873] dark:text-slate-300">{lead.assignee?.full_name || "Unassigned"}</td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openDetails(lead)} className="rounded-lg p-1.5 text-[#777873] hover:bg-[#EDEDEA] hover:text-[#FA4548]" title="View details"><Eye className="h-4 w-4" /></button>
                        <Link href={`/followups?lead=${lead.id}`} className="rounded-lg p-1.5 text-[#777873] hover:bg-[#EDEDEA] hover:text-[#399B72]" title="Follow-ups"><PhoneCall className="h-4 w-4" /></Link>
                        <Link href={`/meetings?lead=${lead.id}`} className="rounded-lg p-1.5 text-[#777873] hover:bg-[#EDEDEA] hover:text-[#FA4548]" title="Meetings"><Calendar className="h-4 w-4" /></Link>
                        {can("leads", "edit") && <button type="button" onClick={() => openEdit(lead)} className="rounded-lg p-1.5 text-[#777873] hover:bg-[#EDEDEA] hover:text-[#FA4548]" title="Edit"><Pencil className="h-4 w-4" /></button>}
                        {can("leads", "delete") && <button type="button" onClick={() => handleDelete(lead)} className="rounded-lg p-1.5 text-[#777873] hover:bg-[#E45A5A]/12 hover:text-[#E45A5A]" title="Delete"><Trash2 className="h-4 w-4" /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
          <Card className="overflow-hidden p-0">
            <PaginationBar
              page={pg.page}
              pageSize={pg.pageSize}
              totalItems={pg.totalItems}
              onPageChange={pg.setPage}
              onPageSizeChange={pg.setPageSize}
              pageSizeOptions={[15, 30, 50, 100]}
              className="border-t-0"
            />
          </Card>
        </>
      )}

      {/* Add / Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingLead ? "Edit Lead" : "Add New Lead"} description="Business Name, Mobile, WhatsApp, City, and State are required." size="xl">
        <form onSubmit={handleSave} className="space-y-4">
          {duplicateMatches.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Possible duplicate business detected:</p>
                <p>{duplicateMatches.map((m) => `${m.business_name} (${m.lead_code})`).join(", ")}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Business Name" required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} placeholder="e.g. Sri Murugan Bakery" />
            <Select label="Website Status" value={form.website_status} onChange={(e) => setForm({ ...form, website_status: e.target.value })} options={WEBSITE_STATUSES.map((s) => ({ label: s, value: s }))} />
            <Select label="Lead Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={LEAD_STATUSES.map((s) => ({ label: s, value: s }))} />
            <Select label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as "High" | "Medium" | "Low" })} options={LEAD_PRIORITIES.map((p) => ({ label: p, value: p }))} />
            <Input label="Contact Person Name" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} placeholder="Optional" />
            <Input
              label="Mobile Number"
              type="tel"
              inputMode="numeric"
              required
              maxLength={15}
              value={form.mobile}
              onChange={(e) =>
                setForm({ ...form, mobile: e.target.value.replace(/\D/g, "").slice(0, 15) })
              }
              placeholder="Digits only (e.g. 9876543210)"
            />
            <Input
              label="WhatsApp Number"
              type="tel"
              inputMode="numeric"
              required
              maxLength={15}
              value={form.whatsapp}
              onChange={(e) =>
                setForm({ ...form, whatsapp: e.target.value.replace(/\D/g, "").slice(0, 15) })
              }
              placeholder="Digits only (e.g. 9876543210)"
            />
            <Input label="Email Address" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Optional" />
            <Select label="Business Category" placeholder="Select category (optional)" value={form.business_category} onChange={(e) => setForm({ ...form, business_category: e.target.value })} options={BUSINESS_CATEGORIES.map((c) => ({ label: c, value: c }))} />
            <Select label="Lead Source" placeholder="Select source (optional)" value={form.lead_source} onChange={(e) => setForm({ ...form, lead_source: e.target.value })} options={LEAD_SOURCES.map((s) => ({ label: s, value: s }))} />
            <Input
              label="State"
              required
              list="india-states-list"
              value={form.state}
              onChange={(e) => {
                const nextState = e.target.value;
                setForm({
                  ...form,
                  state: nextState,
                  city: nextState.trim() ? form.city : "",
                });
              }}
              placeholder="Start typing state..."
              autoComplete="off"
            />
            <datalist id="india-states-list">
              {ALL_INDIA_STATES.map((st) => (
                <option key={st} value={st} />
              ))}
            </datalist>
            {form.state.trim().length > 0 && (
              <>
                <Input
                  label="City"
                  required
                  list="india-cities-list"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Start typing city..."
                  autoComplete="off"
                />
                <datalist id="india-cities-list">
                  {getCitiesForState(form.state).map((ct) => (
                    <option key={ct} value={ct} />
                  ))}
                </datalist>
              </>
            )}
            <Input label="Location / Address" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            <Input label="Existing Website URL" value={form.existing_website_url} onChange={(e) => setForm({ ...form, existing_website_url: e.target.value })} placeholder="https://..." />
            <Input label="Google Maps Link" value={form.google_maps_url} onChange={(e) => setForm({ ...form, google_maps_url: e.target.value })} />
            <Input label="Instagram URL" value={form.instagram_url} onChange={(e) => setForm({ ...form, instagram_url: e.target.value })} />
            <Input label="Facebook URL" value={form.facebook_url} onChange={(e) => setForm({ ...form, facebook_url: e.target.value })} />
            <Select label="Assign Employee" placeholder="Unassigned" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} options={users.map((u) => ({ label: u.full_name || u.email, value: u.id }))} />
          </div>
          <Textarea label="Business Description" rows={2} value={form.business_description} onChange={(e) => setForm({ ...form, business_description: e.target.value })} />
          <Textarea label="Additional Notes" rows={2} value={form.additional_notes} onChange={(e) => setForm({ ...form, additional_notes: e.target.value })} />

          <div className="flex justify-end gap-2 border-t border-[#E3E5E4] pt-4">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>{editingLead ? "Save Changes" : "Create Lead"}</Button>
          </div>
        </form>
      </Modal>

      {/* Details & History Modal */}
      <Modal isOpen={detailLead !== null} onClose={() => setDetailLead(null)} title={detailLead?.business_name || ""} description={detailLead ? `${detailLead.lead_code} · ${detailLead.website_status}` : undefined} size="lg">
        {detailLead && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#EDEDEA] p-4 text-xs dark:bg-[#282c2a]">
              <div><span className="text-[#A0A19D]">Contact:</span> <strong>{detailLead.contact_person || "—"}</strong></div>
              <div><span className="text-[#A0A19D]">Mobile:</span> <strong>{detailLead.mobile || "—"}</strong></div>
              <div><span className="text-[#A0A19D]">City:</span> <strong>{detailLead.city || "—"}</strong></div>
              <div><span className="text-[#A0A19D]">Source:</span> <strong>{detailLead.lead_source || "—"}</strong></div>
              <div><span className="text-[#A0A19D]">Status:</span> <StatusBadge status={detailLead.status} /></div>
              <div><span className="text-[#A0A19D]">Priority:</span> <StatusBadge status={detailLead.priority} /></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/followups?lead=${detailLead.id}`}><Button size="xs" variant="outline" leftIcon={<PhoneCall className="h-3.5 w-3.5" />}>Add Follow-up</Button></Link>
              <Link href={`/meetings?lead=${detailLead.id}`}><Button size="xs" variant="outline" leftIcon={<Calendar className="h-3.5 w-3.5" />}>Schedule Meeting</Button></Link>
              <Link href={`/quotations?lead=${detailLead.id}`}><Button size="xs" variant="primary">Create Quotation</Button></Link>
            </div>
            <form onSubmit={addLeadNote} className="space-y-2">
              <Textarea label="Add Activity Note" rows={2} value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Log a call summary or observation..." />
              <Button type="submit" size="xs">Save Note</Button>
            </form>
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#777873]">Activity History</h3>
              {detailActivities.length === 0 ? (
                <p className="text-xs text-[#A0A19D]">No activity recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailActivities.map((act) => (
                    <div key={act.id} className="rounded-xl border border-[#E3E5E4] p-3 text-xs dark:border-[#323734]">
                      <p className="font-medium text-[#29291F] dark:text-slate-200">{act.summary}</p>
                      <p className="mt-1 text-[11px] text-[#A0A19D]">{act.actor?.full_name || "User"} · {formatDateTime(act.created_at)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Lead"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.business_name}"? This will remove it from your active leads list.`
            : ""
        }
        confirmLabel="Delete Lead"
        variant="danger"
        isLoading={isDeleting}
      />
    </>
  );
}
