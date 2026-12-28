import React, { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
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
  duration_type?: string;
  days_count: number;
  status: string;
  reason: string;
  approval_comments?: string | null;
  rejection_reason?: string | null;
}

interface BalanceRow {
  leave_type: string;
  allocated_days: number;
  used_days: number;
  remaining_days: number;
  year: number;
}

const LEAVE_TYPES = [
  "Casual Leave",
  "Sick Leave",
  "Earned Leave",
  "Personal Leave",
  "Unpaid Leave",
  "Optional Holiday",
];

const DURATIONS = ["Full Day", "First Half", "Second Half"] as const;

export default function LeaveScreen() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);

  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [durationType, setDurationType] = useState<(typeof DURATIONS)[number]>("Full Day");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState("");

  const leavesQ = useQuery({
    queryKey: ["leaves-my"],
    queryFn: () => apiRequest<LeaveRow[]>("/api/leaves/my/"),
  });
  const balancesQ = useQuery({
    queryKey: ["leaves-balance"],
    queryFn: () => apiRequest<BalanceRow[]>("/api/leaves/balance/"),
  });
  const holidaysQ = useQuery({
    queryKey: ["holidays"],
    queryFn: () => apiRequest<HolidayRow[]>("/api/company-holidays/"),
  });

  const applyLeave = useMutation({
    mutationFn: () =>
      apiRequest<LeaveRow>("/api/leaves/apply/", {
        method: "POST",
        body: JSON.stringify({
          leave_type: leaveType,
          duration_type: durationType,
          start_date: startDate.trim(),
          end_date: durationType === "Full Day" ? endDate.trim() : startDate.trim(),
          reason: reason.trim(),
        }),
      }),
    onSuccess: (created) => {
      setReason("");
      qc.invalidateQueries({ queryKey: ["leaves-my"] });
      qc.invalidateQueries({ queryKey: ["leaves-balance"] });
      Alert.alert(
        "Submitted",
        `${created.leave_type} (${created.days_count}d) sent to HR/Manager for approval.`
      );
    },
    onError: (e: Error) => Alert.alert("Cannot Submit Leave", e.message),
  });

  const cancelLeave = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/leaves/${id}/cancel/`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves-my"] });
      qc.invalidateQueries({ queryKey: ["leaves-balance"] });
      Alert.alert("Cancelled", "Your pending leave request was cancelled.");
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const handleSubmit = () => {
    if (!reason.trim()) {
      Alert.alert("Required", "Enter a reason for your leave request.");
      return;
    }
    applyLeave.mutate();
  };

  const confirmCancel = (lv: LeaveRow) => {
    Alert.alert("Cancel Leave Request", `Cancel your ${lv.leave_type} on ${lv.start_date}?`, [
      { text: "Keep", style: "cancel" },
      { text: "Cancel Request", style: "destructive", onPress: () => cancelLeave.mutate(lv.id) },
    ]);
  };

  const refreshing = leavesQ.isRefetching || balancesQ.isRefetching || holidaysQ.isRefetching;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            leavesQ.refetch();
            balancesQ.refetch();
            holidaysQ.refetch();
          }}
        />
      }
    >
      {leavesQ.error || holidaysQ.error ? (
        <View style={[styles.card, { borderColor: "#FA454850", backgroundColor: "#FA454812" }]}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: colors.error }}>
            Failed to load leave data
          </Text>
          <Text style={{ fontSize: 12, color: colors.text }}>
            {((leavesQ.error || holidaysQ.error) as Error).message}
          </Text>
        </View>
      ) : null}

      {(balancesQ.data ?? []).length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>Leave Balance</Text>
          <View style={styles.balanceGrid}>
            {(balancesQ.data ?? []).map((b) => (
              <View key={b.leave_type} style={styles.balanceTile}>
                <Text style={styles.balanceValue}>{b.remaining_days}</Text>
                <Text style={styles.balanceLabel}>{b.leave_type.replace(" Leave", "")}</Text>
                <Text style={styles.balanceSub}>
                  {b.used_days} / {b.allocated_days} used
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.title}>Apply for Leave</Text>

        <Text style={styles.label}>Leave Type</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {LEAVE_TYPES.map((t) => (
            <Pressable
              key={t}
              onPress={() => setLeaveType(t)}
              style={[styles.chip, leaveType === t && styles.chipActive]}
            >
              <Text style={[styles.chipText, leaveType === t && styles.chipTextActive]}>{t}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Text style={styles.label}>Duration</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {DURATIONS.map((d) => (
            <Pressable
              key={d}
              onPress={() => {
                setDurationType(d);
                if (d !== "Full Day") setEndDate(startDate);
              }}
              style={[styles.chip, { flex: 1, alignItems: "center" }, durationType === d && styles.chipActive]}
            >
              <Text style={[styles.chipText, durationType === d && styles.chipTextActive]}>{d}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>From (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={startDate}
              onChangeText={(v) => {
                setStartDate(v);
                if (durationType !== "Full Day") setEndDate(v);
              }}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.muted}
            />
          </View>
          {durationType === "Full Day" ? (
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>To (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.muted}
              />
            </View>
          ) : null}
        </View>

        <Text style={styles.label}>Reason</Text>
        <TextInput
          style={[styles.input, { height: 76, textAlignVertical: "top", paddingTop: 10 }]}
          multiline
          value={reason}
          onChangeText={setReason}
          placeholder="Reason for leave..."
          placeholderTextColor={colors.muted}
        />

        <Pressable
          style={[styles.btn, applyLeave.isPending && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={applyLeave.isPending}
        >
          <Text style={styles.btnText}>
            {applyLeave.isPending ? "Submitting..." : "Submit Leave Request"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>My Leave Requests</Text>
        {(leavesQ.data ?? []).length === 0 ? (
          <Text style={styles.sub}>No leave requests submitted yet.</Text>
        ) : (
          (leavesQ.data ?? []).map((lv) => (
            <View key={lv.id} style={styles.row}>
              <View style={{ flex: 1, paddingRight: 8, gap: 2 }}>
                <Text style={styles.itemTitle}>
                  {lv.leave_type} · {lv.days_count}d
                  {lv.duration_type && lv.duration_type !== "Full Day" ? ` (${lv.duration_type})` : ""}
                </Text>
                <Text style={styles.sub}>
                  {lv.start_date}
                  {lv.end_date !== lv.start_date ? ` to ${lv.end_date}` : ""} · {lv.reason}
                </Text>
                {lv.rejection_reason ? (
                  <Text style={[styles.sub, { color: colors.error }]}>
                    Rejected: {lv.rejection_reason}
                  </Text>
                ) : null}
                {lv.approval_comments ? (
                  <Text style={[styles.sub, { color: colors.success }]}>
                    Note: {lv.approval_comments}
                  </Text>
                ) : null}
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <Text
                  style={[
                    styles.status,
                    {
                      color:
                        lv.status === "Approved"
                          ? colors.success
                          : lv.status === "Rejected"
                            ? colors.error
                            : lv.status === "Cancelled"
                              ? colors.muted
                              : colors.warning,
                    },
                  ]}
                >
                  {lv.status}
                </Text>
                {lv.status === "Pending" ? (
                  <Pressable onPress={() => confirmCancel(lv)} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Company Holidays</Text>
        {(holidaysQ.data ?? []).length === 0 ? (
          <Text style={styles.sub}>No published holidays.</Text>
        ) : (
          (holidaysQ.data ?? []).map((h) => (
            <View key={h.id} style={styles.row}>
              <View>
                <Text style={styles.itemTitle}>{h.holiday_name}</Text>
                <Text style={styles.sub}>{h.holiday_type}</Text>
              </View>
              <Text style={styles.holDate}>{h.start_date}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: colors.border, gap: 10 },
  title: { fontSize: 16, fontWeight: "800", color: colors.text },
  label: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginTop: 2 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, fontSize: 13, color: colors.text, backgroundColor: "#FFFFFF" },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 11, fontWeight: "700", color: colors.text },
  chipTextActive: { color: "#FFFFFF" },
  btn: { height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: 4 },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  itemTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
  sub: { fontSize: 11, color: colors.textSecondary },
  status: { fontSize: 11, fontWeight: "800" },
  cancelBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#FA454850", backgroundColor: "#FA454812" },
  cancelText: { fontSize: 10, fontWeight: "700", color: colors.error },
  holDate: { fontSize: 11, fontWeight: "700", color: colors.primary },
  balanceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  balanceTile: { minWidth: "30%", flex: 1, backgroundColor: colors.bg, borderRadius: 14, padding: 10, alignItems: "center" },
  balanceValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
  balanceLabel: { fontSize: 11, fontWeight: "700", color: colors.text, marginTop: 2 },
  balanceSub: { fontSize: 10, color: colors.textSecondary },
});
