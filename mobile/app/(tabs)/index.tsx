import React from "react";
import { Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/store/authStore";
import {
  checkInToday,
  checkOutToday,
  fetchMyAttendance,
  fetchMyInternship,
  fetchMyNotifications,
  fetchMyTasks,
  fetchPublishedHolidays,
  markNotificationRead,
} from "@/lib/mobileData";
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

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface InternMeResponse {
  intern: {
    id: string;
    intern_code: string;
    program_title?: string | null;
    duration_label?: string | null;
    domain?: string | null;
    mentor_name?: string | null;
    mentor_email?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    progress_percentage: number;
    status: string;
  } | null;
  evaluation: {
    final_score: number;
    feedback?: string | null;
    evaluated_at: string;
  } | null;
  certificate: {
    certificate_number: string;
    issue_date: string;
  } | null;
}

export default function HomeScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useAuthStore((s) => s.profile);
  const userId = useAuthStore((s) => s.userId);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  const attQuery = useQuery({
    queryKey: ["attendance-my", userId],
    queryFn: () => fetchMyAttendance(userId),
  });
  const tasksQuery = useQuery({
    queryKey: ["tasks-my", userId],
    queryFn: () => fetchMyTasks(userId),
  });
  const holidaysQuery = useQuery({
    queryKey: ["holidays"],
    queryFn: () => fetchPublishedHolidays(),
  });
  const notifsQuery = useQuery({
    queryKey: ["notifications-my", userId],
    queryFn: () => fetchMyNotifications(userId),
  });
  const unreadNotifs = (notifsQuery.data ?? []).filter((n) => !n.is_read).slice(0, 5);
  const markRead = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications-my"] }),
  });
  const internQuery = useQuery({
    queryKey: ["internship-me", userId],
    queryFn: () => fetchMyInternship(userId),
  });
  const intern = internQuery.data?.intern ?? null;
  const internEval = internQuery.data?.evaluation ?? null;
  const internCert = internQuery.data?.certificate ?? null;

  const today = new Date().toISOString().slice(0, 10);
  const todayAtt = (attQuery.data ?? []).find((a) => a.attendance_date === today);
  const pendingTasks = (tasksQuery.data ?? []).filter((t) => t.status !== "Completed").length;
  const completedTasks = (tasksQuery.data ?? []).filter((t) => t.status === "Completed").length;

  const checkIn = useMutation({
    mutationFn: () => checkInToday(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-my"] });
      Alert.alert("Checked In", "Server timestamp recorded.");
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const checkOut = useMutation({
    mutationFn: () => checkOutToday(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-my"] });
      Alert.alert("Checked Out", "Working hours calculated.");
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const refreshing = attQuery.isRefetching || tasksQuery.isRefetching;
  const firstError =
    (attQuery.error as Error | null)?.message ||
    (tasksQuery.error as Error | null)?.message ||
    (holidaysQuery.error as Error | null)?.message ||
    (internQuery.error as Error | null)?.message ||
    null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            refreshProfile();
            attQuery.refetch();
            tasksQuery.refetch();
            holidaysQuery.refetch();
            internQuery.refetch();
            notifsQuery.refetch();
          }}
        />
      }
    >
      {firstError ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>Unable to load data</Text>
          <Text style={styles.errorText}>{firstError}</Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => {
              attQuery.refetch();
              tasksQuery.refetch();
              holidaysQuery.refetch();
              internQuery.refetch();
            }}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Hello, {profile?.full_name?.split(" ")[0] || "Team"}</Text>
            <Text style={styles.meta}>
              {profile?.designation || "Employee"} · {profile?.department || "TK Infotechsoft"}
            </Text>
          </View>
          <Pressable onPress={() => router.push("/(tabs)/profile")}>
            {profile?.avatar_url ? (
              <Image
                source={{ uri: profile.avatar_url }}
                style={styles.heroAvatarImg}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.heroAvatar}>
                <Text style={styles.heroAvatarText}>
                  {(profile?.full_name || profile?.email || "TK").slice(0, 2).toUpperCase()}
                </Text>
              </View>
            )}
          </Pressable>
        </View>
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

      {unreadNotifs.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Notifications ({unreadNotifs.length} new)</Text>
          {unreadNotifs.map((n) => (
            <Pressable
              key={n.id}
              style={styles.listItem}
              onPress={() => markRead.mutate(n.id)}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.itemTitle}>{n.title}</Text>
                <Text style={styles.itemSub}>{n.message}</Text>
              </View>
              <Text style={styles.datePill}>Mark Read</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {intern ? (
        <View style={styles.card}>
          <View style={styles.internHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>My Internship</Text>
              <Text style={styles.itemTitle}>{intern.program_title || "Internship Track"}</Text>
              <Text style={styles.itemSub}>
                {intern.intern_code} · {intern.duration_label || "Ongoing"}
                {intern.domain ? ` · ${intern.domain}` : ""}
              </Text>
            </View>
            <Text style={styles.datePill}>{intern.status}</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.max(0, intern.progress_percentage || 0))}%` },
              ]}
            />
          </View>
          <Text style={styles.itemSub}>Progress: {intern.progress_percentage || 0}%</Text>

          <View style={styles.listItem}>
            <Text style={styles.itemSub}>Mentor</Text>
            <Text style={styles.itemTitle}>{intern.mentor_name || "Unassigned"}</Text>
          </View>
          {(intern.start_date || intern.end_date) ? (
            <View style={styles.listItem}>
              <Text style={styles.itemSub}>Duration</Text>
              <Text style={styles.itemSub}>
                {intern.start_date || "—"} to {intern.end_date || "—"}
              </Text>
            </View>
          ) : null}
          {internEval ? (
            <View style={styles.listItem}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.itemTitle}>Latest Evaluation</Text>
                {internEval.feedback ? <Text style={styles.itemSub}>{internEval.feedback}</Text> : null}
              </View>
              <Text style={[styles.datePill, { color: colors.success, backgroundColor: "#399B721A" }]}>
                {internEval.final_score}%
              </Text>
            </View>
          ) : null}
          {internCert ? (
            <View style={styles.listItem}>
              <View>
                <Text style={styles.itemTitle}>Certificate Issued</Text>
                <Text style={styles.itemSub}>{internCert.certificate_number}</Text>
              </View>
              <Text style={[styles.datePill, { color: colors.success, backgroundColor: "#399B721A" }]}>
                {internCert.issue_date}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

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
  heroTopRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroAvatar: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
  heroAvatarImg: { width: 48, height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border },
  heroAvatarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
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
  internHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: colors.border, overflow: "hidden", marginBottom: 6 },
  progressFill: { height: 8, borderRadius: 8, backgroundColor: colors.primary },
  errorCard: { backgroundColor: "#FA454814", borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "#FA454840", gap: 6 },
  errorTitle: { fontSize: 13, fontWeight: "800", color: colors.error },
  errorText: { fontSize: 12, color: colors.text },
  retryBtn: { alignSelf: "flex-start", backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, marginTop: 4 },
  retryText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
});
