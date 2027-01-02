import React, { useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { fetchMyInternship } from "@/lib/mobileData";
import { colors } from "@/theme/colors";

export default function ProfileScreen() {
  const { profile, userId, refreshProfile, signOut } = useAuthStore();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const internQuery = useQuery({
    queryKey: ["internship-me", userId],
    queryFn: () => fetchMyInternship(userId),
  });
  const intern = internQuery.data?.intern ?? null;
  const evaluation = internQuery.data?.evaluation ?? null;
  const cert = internQuery.data?.certificate ?? null;

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshProfile(), internQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.card}>
        {profile?.avatar_url ? (
          <Image
            source={{ uri: profile.avatar_url }}
            style={styles.avatarImg}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.full_name || profile?.email || "TK").slice(0, 2).toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={styles.name}>{profile?.full_name || "Employee"}</Text>
        <Text style={styles.sub}>{profile?.email}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Department</Text>
          <Text style={styles.val}>{profile?.department || "—"}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Designation</Text>
          <Text style={styles.val}>{profile?.designation || "—"}</Text>
        </View>
        <View style={[styles.row, { borderBottomWidth: 0 }]}>
          <Text style={styles.label}>Phone</Text>
          <Text style={styles.val}>{profile?.phone || "—"}</Text>
        </View>
      </View>

      {intern ? (
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Intern ID</Text>
            <Text style={styles.val}>{intern.intern_code}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Program</Text>
            <Text style={styles.val}>{intern.program_title || "—"}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Mentor</Text>
            <Text style={styles.val}>{intern.mentor_name || "Unassigned"}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Status</Text>
            <Text style={styles.val}>{intern.status}</Text>
          </View>
          {evaluation ? (
            <View style={styles.row}>
              <Text style={styles.label}>Evaluation</Text>
              <Text style={[styles.val, { color: colors.success }]}>{evaluation.final_score}%</Text>
            </View>
          ) : null}
          {cert ? (
            <View style={[styles.row, { borderBottomWidth: 0 }]}>
              <Text style={styles.label}>Certificate</Text>
              <Text style={[styles.val, { color: colors.success }]}>{cert.certificate_number}</Text>
            </View>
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
  avatar: { width: 76, height: 76, borderRadius: 24, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  avatarImg: { width: 76, height: 76, borderRadius: 24, marginBottom: 10, borderWidth: 2, borderColor: colors.border },
  avatarText: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "800", color: colors.text },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  row: { width: "100%", flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  label: { fontSize: 13, color: colors.textSecondary },
  val: { fontSize: 13, fontWeight: "700", color: colors.text },
  logoutBtn: { height: 48, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  logoutText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});
