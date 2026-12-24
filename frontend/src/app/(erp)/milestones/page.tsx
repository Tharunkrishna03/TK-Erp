"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import type { ProjectMilestone } from "@/lib/types";
import { Card, EmptyState, LoadingState, PageHeader, StatusBadge } from "@/components/ui";

export default function MilestonesPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("project_milestones")
        .select("*, project:projects(id, name, project_code)")
        .order("sequence_order", { ascending: true });
      if (error) throw error;
      setMilestones((data ?? []) as unknown as ProjectMilestone[]);
    } catch (err) {
      showToast("Failed to load milestones", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateStatus = async (id: string, status: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("project_milestones").update({
      status,
      completed_at: status === "Completed" ? new Date().toISOString() : null,
    }).eq("id", id);
    if (error) { showToast("Update failed", error.message, "error"); return; }
    showToast("Milestone updated", status, "success");
    await loadData();
  };

  return (
    <>
      <PageHeader title="Project Milestones" description="The 11 standard website development delivery stages across all active projects." />
      {isLoading ? (
        <LoadingState label="Loading milestones..." />
      ) : milestones.length === 0 ? (
        <EmptyState icon={<Flag className="h-6 w-6" />} title="No milestones yet" description="Create a project to automatically seed all 11 standard delivery milestones." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">#</th>
                  <th className="p-3.5">Milestone</th>
                  <th className="p-3.5">Project</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {milestones.map((m) => (
                  <tr key={m.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5 text-xs font-mono text-[#A0A19D]">{m.sequence_order}</td>
                    <td className="p-3.5 font-semibold text-[#29291F] dark:text-white">{m.title}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{m.project?.name || "—"}</td>
                    <td className="p-3.5">
                      {can("milestones", "edit") || can("projects", "edit") ? (
                        <select value={m.status} onChange={(e) => updateStatus(m.id, e.target.value)} className="rounded-lg border border-[#E3E5E4] bg-white px-2 py-1 text-xs dark:border-[#323734] dark:bg-[#161817]">
                          {["Pending", "In Progress", "Completed", "Blocked"].map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : <StatusBadge status={m.status} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
