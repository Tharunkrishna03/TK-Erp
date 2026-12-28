"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckSquare, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { LEAD_PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Project, ProjectTask, UserProfile } from "@/lib/types";
import { Button, Card, EmptyState, Input, LoadingState, Modal, PageHeader, Select, StatusBadge, Textarea } from "@/components/ui";
import { SearchInput } from "@/components/ui/TableToolbar";

export default function TasksPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<Pick<Project, "id" | "name">[]>([]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        (t.title || "").toLowerCase().includes(q) ||
        (t.project?.name || "").toLowerCase().includes(q) ||
        (t.assignee?.full_name || "").toLowerCase().includes(q) ||
        (t.status || "").toLowerCase().includes(q)
    );
  }, [tasks, search]);
  const [users, setUsers] = useState<Pick<UserProfile, "id" | "full_name">[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [dueDate, setDueDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [tRes, pRes, uRes] = await Promise.all([
        supabase.from("project_tasks").select("*, project:projects(id, name, project_code), assignee:profiles!project_tasks_assigned_to_fkey(id, full_name)").order("created_at", { ascending: false }),
        supabase.from("projects").select("id, name").order("name"),
        supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      if (tRes.error) throw tRes.error;
      setTasks((tRes.data ?? []) as unknown as ProjectTask[]);
      setProjects((pRes.data ?? []) as Pick<Project, "id" | "name">[]);
      setUsers((uRes.data ?? []) as Pick<UserProfile, "id" | "full_name">[]);
    } catch (err) {
      showToast("Failed to load tasks", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("project_tasks").insert({
        project_id: projectId,
        title: title.trim(),
        description: description.trim() || null,
        assigned_to: assignedTo || null,
        priority,
        due_date: dueDate || null,
        status: "To Do",
        created_by: userId,
      });
      if (error) throw error;

      if (assignedTo && assignedTo !== userId) {
        const projectName = projects.find((p) => p.id === projectId)?.name || "Project";
        await supabase.from("notifications").insert({
          user_id: assignedTo,
          type: "task_assigned",
          title: "New Task Assigned",
          message: `${title.trim()} (${projectName})${dueDate ? ` · Due ${dueDate}` : ""}`,
          link_url: "/tasks",
        });
      }

      showToast("Task created", assignedTo ? "Task saved and assignee notified." : title, "success");
      setIsOpen(false);
      setTitle(""); setDescription("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const updateTaskStatus = async (task: ProjectTask, status: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("project_tasks").update({
      status,
      progress_percentage: status === "Completed" ? 100 : status === "To Do" ? 0 : task.progress_percentage || 50,
    }).eq("id", task.id);
    if (error) { showToast("Update failed", error.message, "error"); return; }
    showToast("Task updated", "Project progress recalculated automatically.", "success");
    await loadData();
  };

  return (
    <>
      <PageHeader
        title="Task Management"
        description="Completing tasks automatically updates parent project progress."
        actions={can("tasks", "create") ? <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Add Task</Button> : undefined}
      />

      <SearchInput value={search} onChange={setSearch} placeholder="Search task, project, assignee..." />
      {isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : filteredTasks.length === 0 ? (
        <EmptyState icon={<CheckSquare className="h-6 w-6" />} title="No tasks found" description="Assign development and design tasks to your team." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {TASK_STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div key={col} className="space-y-3 rounded-2xl border border-[#E3E5E4]/70 bg-[#EDEDEA]/60 p-3 dark:border-[#323734] dark:bg-[#1f2220]/70">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#29291F] dark:text-slate-200">{col}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#777873]">{colTasks.length}</span>
                </div>
                {colTasks.map((t) => (
                  <Card key={t.id} className="space-y-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#29291F] dark:text-white">{t.title}</p>
                      <StatusBadge status={t.priority} />
                    </div>
                    <p className="text-[11px] text-[#FA4548]">{t.project?.name}</p>
                    <p className="text-[11px] text-[#777873]">{t.assignee?.full_name || "Unassigned"} · Due {formatDate(t.due_date)}</p>
                    <select value={t.status} onChange={(e) => updateTaskStatus(t, e.target.value)} className="w-full rounded-lg border border-[#E3E5E4] bg-white px-2 py-1 text-[11px] dark:border-[#323734] dark:bg-[#161817]">
                      {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </Card>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Create Task">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select label="Project" required placeholder="Select project" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projects.map((p) => ({ label: p.name, value: p.id }))} />
          <Input label="Task Title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Build responsive hero section" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select label="Assign To" placeholder="Unassigned" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} options={users.map((u) => ({ label: u.full_name, value: u.id }))} />
            <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as "High" | "Medium" | "Low")} options={LEAD_PRIORITIES.map((p) => ({ label: p, value: p }))} />
            <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <Textarea label="Description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Create Task</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
