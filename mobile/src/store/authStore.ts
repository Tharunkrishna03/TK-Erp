import { create } from "zustand";
import { isSupabaseConfigured, supabase, supabaseConfigError } from "@/lib/supabase";

export interface EmployeeProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  designation?: string | null;
  department?: string | null;
  is_active: boolean;
}

interface AuthState {
  userId: string | null;
  profile: EmployeeProfile | null;
  isReady: boolean;
  loadSession: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

async function fetchMergedProfile(userId: string): Promise<EmployeeProfile | null> {
  const { data: prof } = await supabase
    .from("profiles")
    .select("id, email, full_name, phone, avatar_url, designation, department, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!prof) return null;

  const merged: EmployeeProfile = { ...(prof as EmployeeProfile) };
  if (!merged.department || !merged.designation || !merged.phone) {
    const { data: emp } = await supabase
      .from("employees")
      .select("department, designation, mobile")
      .eq("profile_id", userId)
      .maybeSingle();
    if (emp) {
      merged.department = merged.department || emp.department || null;
      merged.designation = merged.designation || emp.designation || null;
      merged.phone = merged.phone || emp.mobile || null;
    }
  }
  return merged;
}

let authListenerAttached = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  userId: null,
  profile: null,
  isReady: false,

  refreshProfile: async () => {
    const uid = get().userId;
    if (!isSupabaseConfigured || !uid) return;
    try {
      const merged = await fetchMergedProfile(uid);
      if (merged) {
        set({ profile: merged });
      }
    } catch {
      // Keep existing profile on transient failure
    }
  },

  loadSession: async () => {
    if (!isSupabaseConfigured) {
      set({ userId: null, profile: null, isReady: true });
      return;
    }

    if (!authListenerAttached) {
      authListenerAttached = true;
      try {
        supabase.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT" || !session?.user) {
            set({ userId: null, profile: null, isReady: true });
          }
        });
      } catch {
        // Ignore listener setup failures on restricted devices
      }
    }

    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        set({ userId: null, profile: null, isReady: true });
        return;
      }
      const merged = await fetchMergedProfile(user.id);

      if (!merged || !merged.is_active) {
        await supabase.auth.signOut();
        set({ userId: null, profile: null, isReady: true });
        return;
      }

      set({ userId: user.id, profile: merged, isReady: true });
    } catch {
      set({ userId: null, profile: null, isReady: true });
    }
  },

  signIn: async (email, password) => {
    if (!isSupabaseConfigured) {
      throw new Error(supabaseConfigError || "App is not configured for Supabase.");
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || "Invalid email or password.");
    }
    const merged = await fetchMergedProfile(data.user.id);
    if (!merged || !merged.is_active) {
      await supabase.auth.signOut();
      throw new Error("Account is pending administrator activation.");
    }
    set({ userId: data.user.id, profile: merged, isReady: true });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ userId: null, profile: null });
  },
}));
