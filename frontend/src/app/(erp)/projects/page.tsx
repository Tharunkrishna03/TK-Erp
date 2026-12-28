"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, LayoutGrid, List } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { LEAD_PRIORITIES, PROJECT_STATUSES, STANDARD_MILESTONES } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Client, Project, UserProfile } from "@/lib/types";
import { Button, Card, EmptyState, Input, LoadingState, Modal, PageHeader, Select, StatusBadge, Textarea } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function ProjectsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState("");
  const [clients, setClients] = useState<Pick<Client, "id" | "business_name">[]>([]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.project_code || "").toLowerCase().includes(q) ||
        (p.client?.business_name || "").toLowerCase().includes(q) ||
        (p.status || "").toLowerCase().includes(q)
    );
  }, [projects, search]);

  const pg = usePaginatedList(filteredProjects, 10);
  const [users, setUsers] = useState<Pick<UserProfile, "id" | "full_name">[]>([]);
  const [view, setView] = useState<"list" | "kanban">("list");
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [budget, setBudget] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [managerId, setManagerId] = useState("");
  const [priority, setPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [pRes, cRes, uRes] = await Promise.all([
        supabase.from("projects").select("*, client:clients(id, business_name, client_code), manager:profiles!projects_project_manager_id_fkey(id, full_name)").order("created_at", { ascending: false }),
        supabase.from("clients").select("id, business_name").order("business_name"),
        supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      if (pRes.error) throw pRes.error;
      setProjects((pRes.data ?? []) as unknown as Project[]);
      setClients((cRes.data ?? []) as Pick<Client, "id" | "business_name">[]);
      setUsers((uRes.data ?? []) as Pick<UserProfile, "id" | "full_name">[]);
    } catch (err) {
      showToast("Failed to load projects", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !clientId) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { data: proj, error } = await supabase
        .from("projects")
        .insert({
          name: name.trim(),
          client_id: clientId,
          budget: Number(budget || 0),
          start_date: startDate || null,
          expected_delivery_date: dueDate || null,
          project_manager_id: managerId || null,
          priority,
          description: description.trim() || null,
          status: "Planning",
          created_by: userId,
        })
        .select("id")
        .single();
      if (error) throw error;

      await supabase.from("project_milestones").insert(
        STANDARD_MILESTONES.map((title, idx) => ({
          project_id: proj.id,
          title,
          sequence_order: idx + 1,
        }))
      );
      showToast("Project created", "11 standard web dev milestones initialized.", "success");
      setIsOpen(false);
      setName(""); setClientId(""); setBudget(""); setDescription("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const updateStatus = async (projectId: string, status: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("projects").update({
      status,
      actual_completion_date: status === "Completed" ? new Date().toISOString().slice(0, 10) : null,
    }).eq("id", projectId);
    if (error) { showToast("Update failed", error.message, "error"); return; }
    showToast("Status updated", status, "success");
    await loadData();
  };

  return (
    <>
      <PageHeader
        title="Project Management"
        description="Track website development lifecycle from Planning to Handover."
        actions={
          <>
            <div className="flex rounded-xl border border-[#E3E5E4] bg-white p-0.5 dark:border-[#323734] dark:bg-[#161817]">
              <button type="button" onClick={() => setView("list")} className={`rounded-lg px-2.5 py-1.5 text-xs ${view === "list" ? "bg-[#FA4548] text-white" : "text-[#777873]"}`}><List className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => setView("kanban")} className={`rounded-lg px-2.5 py-1.5 text-xs ${view === "kanban" ? "bg-[#FA4548] text-white" : "text-[#777873]"}`}><LayoutGrid className="h-3.5 w-3.5" /></button>
            </div>
            {can("projects", "create") && <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>New Project</Button>}
          </>
        }
      />

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search project, code, client, status..." />
      {isLoading ? (
        <LoadingState label="Loading projects..." />
      ) : filteredProjects.length === 0 ? (
        <EmptyState icon={<FolderKanban className="h-6 w-6" />} title="No projects found" description="Convert an accepted quotation or create a project manually." />
      ) : view === "kanban" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {["Planning", "Design", "Development", "Testing", "Client Review", "Deployment", "Completed"].map((col) => {
            const colProjects = filteredProjects.filter((p) => p.status === col);
            return (
              <div key={col} className="space-y-3 rounded-2xl border border-[#E3E5E4]/70 bg-[#EDEDEA]/60 p-3 dark:border-[#323734] dark:bg-[#1f2220]/70">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#29291F] dark:text-slate-200">{col}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#777873]">{colProjects.length}</span>
                </div>
                {colProjects.map((p) => (
                  <Card key={p.id} className="space-y-2 p-3.5">
                    <p className="text-sm font-bold text-[#29291F] dark:text-white">{p.name}</p>
                    <p className="text-xs text-[#777873]">{p.client?.business_name}</p>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#FA4548]" style={{ width: `${p.progress_percentage}%` }} />
                    </div>
                    <p className="text-[11px] text-[#777873]">{p.progress_percentage}% · Due {formatDate(p.expected_delivery_date)}</p>
                  </Card>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Project</th>
                  <th className="p-3.5">Client</th>
                  <th className="p-3.5">Budget</th>
                  <th className="p-3.5">Progress</th>
                  <th className="p-3.5">Delivery</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((p) => (
                  <tr key={p.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5"><p className="font-semibold">{p.name}</p><p className="text-xs text-[#777873]">{p.project_code} · PM: {p.manager?.full_name || "Unassigned"}</p></td>
                    <td className="p-3.5 text-xs">{p.client?.business_name || "—"}</td>
                    <td className="p-3.5 text-xs font-semibold">{formatCurrency(p.budget)}</td>
                    <td className="p-3.5 w-36">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-[#FA4548]" style={{ width: `${p.progress_percentage}%` }} />
                        </div>
                        <span className="text-xs font-semibold">{p.progress_percentage}%</span>
                      </div>
                    </td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(p.expected_delivery_date)}</td>
                    <td className="p-3.5">
                      {can("projects", "edit") ? (
                        <select value={p.status} onChange={(e) => updateStatus(p.id, e.target.value)} className="rounded-lg border border-[#E3E5E4] bg-white px-2 py-1 text-xs dark:border-[#323734] dark:bg-[#161817]">
                          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : <StatusBadge status={p.status} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Create Project">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Project Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sri Murugan Bakery Website" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Client" required placeholder="Select client" value={clientId} onChange={(e) => setClientId(e.target.value)} options={clients.map((c) => ({ label: c.business_name, value: c.id }))} />
            <Input label="Budget (INR)" type="number" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
            <Input label="Start Date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <Input label="Expected Delivery" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <Select label="Project Manager" placeholder="Assign PM" value={managerId} onChange={(e) => setManagerId(e.target.value)} options={users.map((u) => ({ label: u.full_name, value: u.id }))} />
            <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as "High" | "Medium" | "Low")} options={LEAD_PRIORITIES.map((p) => ({ label: p, value: p }))} />
          </div>
          <Textarea label="Description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Create Project</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
