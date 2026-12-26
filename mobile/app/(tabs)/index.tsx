import React from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/store/authStore";
import { apiRequest } from "@/lib/api";
import { colors } from "@/theme/colors";

interface AttendanceRow {
  id: string;
  attendance_date: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  working_hours: number;
  status: string;
  is_late: boolean;
}

interface TaskRow {
  id: string;
  title: string;
  status: string;
}

interface HolidayRow {
  id: string;
  holiday_name: string;
  start_date: string;
  holiday_type: string;
}

export default function HomeScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useAuthStore((s) => s.profile);

  const attQuery = useQuery({
    queryKey: ["attendance-my"],
    queryFn: () => apiRequest<AttendanceRow[]>("/api/attendance/my/"),
  });
  const tasksQuery = useQuery({
    queryKey: ["tasks-my"],
    queryFn: () => apiRequest<TaskRow[]>("/api/tasks/my/"),
  });
  const holidaysQuery = useQuery({
    queryKey: ["holidays"],
    queryFn: () => apiRequest<HolidayRow[]>("/api/company-holidays/"),
  });

  const today = new Date().toISOString().slice(0, 10);
  const todayAtt = (attQuery.data ?? []).find((a) => a.attendance_date === today);
  const pendingTasks = (tasksQuery.data ?? []).filter((t) => t.status !== "Completed").length;
  const completedTasks = (tasksQuery.data ?? []).filter((t) => t.status === "Completed").length;

  const checkIn = useMutation({
    mutationFn: () => apiRequest("/api/attendance/check-in/", { method: "POST", body: JSON.stringify({ status: "Present" }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-my"] });
      Alert.alert("Checked In", "Server timestamp recorded.");
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const checkOut = useMutation({
    mutationFn: () => apiRequest("/api/attendance/check-out/", { method: "POST", body: JSON.stringify({ break_minutes: 0 }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-my"] });
      Alert.alert("Checked Out", "Working hours calculated.");
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const refreshing = attQuery.isRefetching || tasksQuery.isRefetching;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            attQuery.refetch();
            tasksQuery.refetch();
            holidaysQuery.refetch();
          }}
        />
      }
    >
      <View style={styles.heroCard}>
        <Text style={styles.greeting}>Hello, {profile?.full_name?.split(" ")[0] || "Team"}</Text>
        <Text style={styles.meta}>
          {profile?.designation || "Employee"} · {profile?.department || "TK Infotechsoft"}
        </Text>
        <View style={styles.actionRow}>
          {!todayAtt?.check_in_at ? (
            <Pressable style={styles.primaryBtn} onPress={() => checkIn.mutate()} disabled={checkIn.isPending}>
              <Text style={styles.primaryBtnText}>{checkIn.isPending ? "Checking In..." : "Check In"}</Text>
            </Pressable>
          ) : !todayAtt?.check_out_at ? (
            <Pressable style={[styles.primaryBtn, { backgroundColor: colors.text }]} onPress={() => checkOut.mutate()} disabled={checkOut.isPending}>
              <Text style={styles.primaryBtnText}>{checkOut.isPending ? "Checking Out..." : "Check Out"}</Text>
            </Pressable>
          ) : (
            <View style={[styles.primaryBtn, { backgroundColor: colors.success }]}>
              <Text style={styles.primaryBtnText}>Done ({todayAtt.working_hours} hrs)</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.kpiRow}>
        <Pressable style={styles.kpiCard} onPress={() => router.push("/(tabs)/tasks")}>
          <Text style={styles.kpiLabel}>Pending Tasks</Text>
          <Text style={styles.kpiValue}>{pendingTasks}</Text>
        </Pressable>
        <Pressable style={styles.kpiCard} onPress={() => router.push("/(tabs)/tasks")}>
          <Text style={styles.kpiLabel}>Completed</Text>
          <Text style={[styles.kpiValue, { color: colors.success }]}>{completedTasks}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Upcoming Holidays</Text>
        {(holidaysQuery.data ?? []).slice(0, 4).length === 0 ? (
          <Text style={styles.empty}>No upcoming published holidays.</Text>
        ) : (
          (holidaysQuery.data ?? []).slice(0, 4).map((h) => (
            <View key={h.id} style={styles.listItem}>
              <View>
                <Text style={styles.itemTitle}>{h.holiday_name}</Text>
                <Text style={styles.itemSub}>{h.holiday_type}</Text>
              </View>
              <Text style={styles.datePill}>{h.start_date}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  heroCard: { backgroundColor: colors.card, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: colors.border },
  greeting: { fontSize: 22, fontWeight: "800", color: colors.text },
  meta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  actionRow: { marginTop: 16 },
  primaryBtn: { height: 46, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  kpiRow: { flexDirection: "row", gap: 12 },
  kpiCard: { flex: 1, backgroundColor: colors.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  kpiValue: { fontSize: 28, fontWeight: "800", color: colors.text, marginTop: 6 },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 10 },
  empty: { fontSize: 12, color: colors.muted },
  listItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  itemTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
  itemSub: { fontSize: 11, color: colors.textSecondary },
  datePill: { fontSize: 11, fontWeight: "700", color: colors.primary, backgroundColor: "#FA45481A", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
});
