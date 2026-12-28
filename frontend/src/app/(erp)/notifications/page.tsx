"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatDateTime } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types";
import { Button, Card, EmptyState, LoadingState, PageHeader } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function NotificationsPage() {
  const { userId } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (n) =>
        (n.title || "").toLowerCase().includes(q) ||
        (n.message || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const pg = usePaginatedList(filteredItems, 10);

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);
      setItems((data ?? []) as NotificationItem[]);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markAllRead = async () => {
    if (!userId) return;
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }).eq("user_id", userId).eq("is_read", false);
    await loadNotifications();
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Reminders for follow-ups, meetings, quotations, projects, and attendance."
        actions={items.some((i) => !i.is_read) ? <Button size="sm" variant="outline" onClick={markAllRead} leftIcon={<CheckCheck className="h-4 w-4" />}>Mark All Read</Button> : undefined}
      />
      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search notifications..." />
      {isLoading ? (
        <LoadingState label="Loading notifications..." />
      ) : filteredItems.length === 0 ? (
        <EmptyState icon={<Bell className="h-6 w-6" />} title="All caught up!" description="You have no matching notifications." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
            {pg.paginatedItems.map((n) => (
              <div key={n.id} className={`flex items-start justify-between gap-4 p-4 ${!n.is_read ? "bg-[#FA4548]/5 dark:bg-blue-950/20" : ""}`}>
                <div>
                  <p className="text-sm font-semibold text-[#29291F] dark:text-white">{n.title}</p>
                  <p className="text-xs text-[#777873] dark:text-[#A0A19D]">{n.message}</p>
                  <p className="mt-1 text-[11px] text-[#A0A19D]">{formatDateTime(n.created_at)}</p>
                </div>
                {!n.is_read && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#FA4548]" />}
              </div>
            ))}
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}
    </>
  );
}
