import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuthStore } from "@/store/authStore";
import { colors } from "@/theme/colors";

export default function LoginScreen() {
  const signIn = useAuthStore((s) => s.signIn);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert("Required", "Enter your approved email and password.");
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (err) {
      Alert.alert("Login Failed", err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <View style={styles.card}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoText}>TK</Text>
        </View>
        <Text style={styles.title}>TK Employee</Text>
        <Text style={styles.subtitle}>TK Infotechsoft</Text>

        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@company.com"
          placeholderTextColor={colors.muted}
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          placeholder="Enter password"
          placeholderTextColor={colors.muted}
          value={password}
          onChangeText={setPassword}
        />

        <Pressable
          onPress={handleLogin}
          disabled={loading}
          style={[styles.button, loading && { opacity: 0.6 }]}
        >
          <Text style={styles.buttonText}>{loading ? "Signing in..." : "Sign In"}</Text>
        </Pressable>

        <Text style={styles.note}>
          Accounts are created by your ERP Administrator.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: 20 },
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.border },
  logoBadge: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primary, alignSelf: "center", alignItems: "center", justifyContent: "center", marginBottom: 14 },
  logoText: { color: "#FFFFFF", fontWeight: "800", fontSize: 18 },
  title: { fontSize: 22, fontWeight: "800", color: colors.text, textAlign: "center" },
  subtitle: { fontSize: 13, color: colors.textSecondary, textAlign: "center", marginBottom: 24 },
  label: { fontSize: 12, fontWeight: "600", color: colors.text, marginBottom: 6, marginTop: 10 },
  input: { height: 46, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontSize: 14, color: colors.text, backgroundColor: "#FFFFFF" },
  button: { height: 48, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: 22 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  note: { fontSize: 11, color: colors.muted, textAlign: "center", marginTop: 16 },
});
