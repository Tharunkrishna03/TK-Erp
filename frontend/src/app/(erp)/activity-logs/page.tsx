"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import type { ActivityLog } from "@/lib/types";
import { Card, EmptyState, LoadingState, PageHeader } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.actor?.full_name || "").toLowerCase().includes(q) ||
        (l.actor?.email || "").toLowerCase().includes(q) ||
        (l.module || "").toLowerCase().includes(q) ||
        (l.action || "").toLowerCase().includes(q) ||
        (l.record_id || "").toLowerCase().includes(q)
    );
  }, [logs, search]);

  const pg = usePaginatedList(filteredLogs, 15);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("activity_logs")
        .select("*, actor:profiles!activity_logs_user_id_fkey(full_name, email)")
        .order("created_at", { ascending: false })
        .limit(100);
      setLogs((data ?? []) as unknown as ActivityLog[]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <>
      <PageHeader title="Activity & Audit Logs" description="Immutable history of all critical ERP operations." />
      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search user, module, action..." />
      {isLoading ? (
        <LoadingState label="Loading audit trail..." />
      ) : filteredLogs.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title="No audit logs found" description="Actions across leads, quotations, projects, and settings are logged automatically." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">User</th>
                  <th className="p-3.5">Module</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((log) => (
                  <tr key={log.id}>
                    <td className="p-3.5 text-xs text-[#777873] whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                    <td className="p-3.5 text-xs font-semibold">{log.actor?.full_name || log.actor?.email || "System"}</td>
                    <td className="p-3.5 text-xs uppercase font-medium text-[#FA4548]">{log.module}</td>
                    <td className="p-3.5 text-xs">{log.action}</td>
                    <td className="p-3.5 font-mono text-[11px] text-[#A0A19D]">{log.record_id ? log.record_id.slice(0, 8) : "—"}</td>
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
