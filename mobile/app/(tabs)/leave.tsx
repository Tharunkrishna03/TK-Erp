import React, { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { colors } from "@/theme/colors";

interface HolidayRow {
  id: string;
  holiday_name: string;
  start_date: string;
  end_date: string;
  holiday_type: string;
}

interface LeaveRow {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  status: string;
  reason: string;
}

export default function LeaveScreen() {
  const userId = useAuthStore((s) => s.userId);
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const leavesQ = useQuery({
    queryKey: ["leaves-my"],
    queryFn: () => apiRequest<LeaveRow[]>("/api/leaves/my/"),
  });
  const holidaysQ = useQuery({
    queryKey: ["holidays"],
    queryFn: () => apiRequest<HolidayRow[]>("/api/company-holidays/"),
  });

  const submitLeave = async () => {
    if (!userId || !reason.trim()) {
      Alert.alert("Required", "Enter a reason for your leave request.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("leave_requests").insert({
        user_id: userId,
        leave_type: "Casual Leave",
        start_date: startDate,
        end_date: startDate,
        duration_type: "Full Day",
        days_count: 1,
        reason: reason.trim(),
        status: "Pending",
      });
      if (error) throw error;
      setReason("");
      qc.invalidateQueries({ queryKey: ["leaves-my"] });
      Alert.alert("Submitted", "Your leave request was sent for approval.");
    } catch (e) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to submit leave");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={<RefreshControl refreshing={leavesQ.isRefetching} onRefresh={() => { leavesQ.refetch(); holidaysQ.refetch(); }} />}
    >
      {(leavesQ.error || holidaysQ.error) ? (
        <View style={[styles.card, { borderColor: "#FA454850", backgroundColor: "#FA454812" }]}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: colors.error }}>Failed to load leave data</Text>
          <Text style={{ fontSize: 12, color: colors.text }}>
            {((leavesQ.error || holidaysQ.error) as Error).message}
          </Text>
        </View>
      ) : null}
      <View style={styles.card}>
        <Text style={styles.title}>Apply for Leave</Text>
        <TextInput style={styles.input} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />
        <TextInput style={[styles.input, { height: 76, textAlignVertical: "top", paddingTop: 10 }]} multiline value={reason} onChangeText={setReason} placeholder="Reason for leave..." />
        <Pressable style={styles.btn} onPress={submitLeave} disabled={submitting}>
          <Text style={styles.btnText}>{submitting ? "Submitting..." : "Submit Leave Request"}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>My Leave History</Text>
        {(leavesQ.data ?? []).map((lv) => (
          <View key={lv.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{lv.leave_type} ({lv.days_count}d)</Text>
              <Text style={styles.sub}>{lv.start_date} · {lv.reason}</Text>
            </View>
            <Text style={[styles.status, { color: lv.status === "Approved" ? colors.success : lv.status === "Rejected" ? colors.error : colors.warning }]}>{lv.status}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Company Holidays</Text>
        {(holidaysQ.data ?? []).map((h) => (
          <View key={h.id} style={styles.row}>
            <View>
              <Text style={styles.itemTitle}>{h.holiday_name}</Text>
              <Text style={styles.sub}>{h.holiday_type}</Text>
            </View>
            <Text style={styles.holDate}>{h.start_date}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: colors.border, gap: 10 },
  title: { fontSize: 16, fontWeight: "800", color: colors.text },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 13, color: colors.text },
  btn: { height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  itemTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
  sub: { fontSize: 11, color: colors.textSecondary },
  status: { fontSize: 11, fontWeight: "800" },
  holDate: { fontSize: 11, fontWeight: "700", color: colors.primary },
});
