import React from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export default function AttendanceScreen() {
  const qc = useQueryClient();
  const { data = [], refetch, isRefetching, error } = useQuery({
    queryKey: ["attendance-my"],
    queryFn: () => apiRequest<AttendanceRow[]>("/api/attendance/my/"),
  });

  const today = new Date().toISOString().slice(0, 10);
  const todayRow = data.find((r) => r.attendance_date === today);

  const checkIn = useMutation({
    mutationFn: () => apiRequest("/api/attendance/check-in/", { method: "POST", body: JSON.stringify({ status: "Present" }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance-my"] }),
    onError: (e: Error) => Alert.alert("Check-in Failed", e.message),
  });

  const checkOut = useMutation({
    mutationFn: () => apiRequest("/api/attendance/check-out/", { method: "POST", body: JSON.stringify({ break_minutes: 0 }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance-my"] }),
    onError: (e: Error) => Alert.alert("Check-out Failed", e.message),
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
    >
      {error ? (
        <View style={[styles.card, { borderColor: "#FA454850", backgroundColor: "#FA454812" }]}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: colors.error }}>Failed to load attendance</Text>
          <Text style={{ fontSize: 12, color: colors.text, marginTop: 4 }}>{(error as Error).message}</Text>
        </View>
      ) : null}
      <View style={styles.card}>
        <Text style={styles.title}>Today ({today})</Text>
        <Text style={styles.sub}>Status: {todayRow?.status || "Not Checked In"}</Text>
        {todayRow?.is_late && <Text style={styles.late}>Late Arrival</Text>}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.primary }, Boolean(todayRow?.check_in_at) && { opacity: 0.4 }]}
            disabled={Boolean(todayRow?.check_in_at) || checkIn.isPending}
            onPress={() => checkIn.mutate()}
          >
            <Text style={styles.btnText}>Check In</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, { backgroundColor: colors.text }, (!todayRow?.check_in_at || Boolean(todayRow?.check_out_at)) && { opacity: 0.4 }]}
            disabled={!todayRow?.check_in_at || Boolean(todayRow?.check_out_at) || checkOut.isPending}
            onPress={() => checkOut.mutate()}
          >
            <Text style={styles.btnText}>Check Out</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Attendance History</Text>
        {data.length === 0 ? (
          <Text style={styles.sub}>No records yet.</Text>
        ) : (
          data.map((r) => (
            <View key={r.id} style={styles.row}>
              <View>
                <Text style={styles.date}>{r.attendance_date}</Text>
                <Text style={styles.sub}>{r.status}{r.is_late ? " (Late)" : ""}</Text>
              </View>
              <Text style={styles.hours}>{r.working_hours} hrs</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: 4 },
  sub: { fontSize: 12, color: colors.textSecondary },
  late: { fontSize: 12, fontWeight: "700", color: colors.warning, marginTop: 4 },
  btn: { flex: 1, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  date: { fontSize: 13, fontWeight: "700", color: colors.text },
  hours: { fontSize: 13, fontWeight: "800", color: colors.success },
});
