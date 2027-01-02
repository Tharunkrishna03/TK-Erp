import React, { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { fetchMyTasks, updateMyTaskStatus } from "@/lib/mobileData";
import { colors } from "@/theme/colors";

interface TaskRow {
  id: string;
  title: string;
  project_name?: string;
  due_date?: string | null;
  priority: string;
  status: string;
  progress_percentage: number;
}

const FILTERS = ["All", "To Do", "In Progress", "Review", "Completed"];

export default function TasksScreen() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  const [filter, setFilter] = useState("All");
  const { data = [], refetch, isRefetching, error } = useQuery({
    queryKey: ["tasks-my", userId],
    queryFn: () => fetchMyTasks(userId),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      updateMyTaskStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks-my"] }),
    onError: (e: Error) => Alert.alert("Update Failed", e.message),
  });

  const filtered = filter === "All" ? data : data.filter((t) => t.status === filter);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
    >
      {error ? (
        <View style={[styles.card, { borderColor: "#FA454850", backgroundColor: "#FA454812" }]}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: colors.error }}>Failed to load tasks</Text>
          <Text style={{ fontSize: 12, color: colors.text, marginTop: 4 }}>{(error as Error).message}</Text>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => (
          <Pressable
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.chip, filter === f && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Text style={[styles.chipText, filter === f && { color: "#FFFFFF" }]}>{f}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.sub}>No tasks found in this view.</Text>
        </View>
      ) : (
        filtered.map((t) => (
          <View key={t.id} style={styles.card}>
            <Text style={styles.title}>{t.title}</Text>
            <Text style={styles.sub}>{t.project_name || "Project"} · Due: {t.due_date || "—"}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              {t.status !== "In Progress" && t.status !== "Completed" && (
                <Pressable style={styles.actionBtn} onPress={() => updateStatus.mutate({ id: t.id, status: "In Progress" })}>
                  <Text style={styles.actionText}>Start</Text>
                </Pressable>
              )}
              {t.status !== "Completed" && (
                <Pressable style={[styles.actionBtn, { backgroundColor: colors.success }]} onPress={() => updateStatus.mutate({ id: t.id, status: "Completed" })}>
                  <Text style={styles.actionText}>Complete</Text>
                </Pressable>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 15, fontWeight: "700", color: colors.text },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.text },
  actionText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
});
