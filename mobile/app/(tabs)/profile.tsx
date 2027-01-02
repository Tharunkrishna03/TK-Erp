import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { fetchMyInternship } from "@/lib/mobileData";
import { colors } from "@/theme/colors";

interface InternMeResponse {
  intern: {
    intern_code: string;
    program_title?: string | null;
    duration_label?: string | null;
    mentor_name?: string | null;
    status: string;
  } | null;
  evaluation: { final_score: number } | null;
  certificate: { certificate_number: string; issue_date: string } | null;
}

export default function ProfileScreen() {
  const { profile, userId, signOut } = useAuthStore();
  const internQuery = useQuery({
    queryKey: ["internship-me", userId],
    queryFn: () => fetchMyInternship(userId),
  });
  const intern = internQuery.data?.intern ?? null;
  const evaluation = internQuery.data?.evaluation ?? null;
  const cert = internQuery.data?.certificate ?? null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(profile?.full_name || profile?.email || "TK").slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.name}>{profile?.full_name || "Employee"}</Text>
        <Text style={styles.sub}>{profile?.email}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.row}><Text style={styles.label}>Department</Text><Text style={styles.val}>{profile?.department || "—"}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Designation</Text><Text style={styles.val}>{profile?.designation || "—"}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Phone</Text><Text style={styles.val}>{profile?.phone || "—"}</Text></View>
      </View>

      {intern ? (
        <View style={styles.card}>
          <View style={styles.row}><Text style={styles.label}>Intern ID</Text><Text style={styles.val}>{intern.intern_code}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Program</Text><Text style={styles.val}>{intern.program_title || "—"}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Mentor</Text><Text style={styles.val}>{intern.mentor_name || "Unassigned"}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Status</Text><Text style={styles.val}>{intern.status}</Text></View>
          {evaluation ? (
            <View style={styles.row}><Text style={styles.label}>Evaluation</Text><Text style={[styles.val, { color: colors.success }]}>{evaluation.final_score}%</Text></View>
          ) : null}
          {cert ? (
            <View style={styles.row}><Text style={styles.label}>Certificate</Text><Text style={[styles.val, { color: colors.success }]}>{cert.certificate_number}</Text></View>
          ) : null}
        </View>
      ) : null}

      <Pressable style={styles.logoutBtn} onPress={signOut}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  avatar: { width: 68, height: 68, borderRadius: 22, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  avatarText: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "800", color: colors.text },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  row: { width: "100%", flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  label: { fontSize: 13, color: colors.textSecondary },
  val: { fontSize: 13, fontWeight: "700", color: colors.text },
  logoutBtn: { height: 48, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  logoutText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});
