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
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

let authListenerAttached = false;

export const useAuthStore = create<AuthState>((set) => ({
  userId: null,
  profile: null,
  isReady: false,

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
      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (!prof || !prof.is_active) {
        await supabase.auth.signOut();
        set({ userId: null, profile: null, isReady: true });
        return;
      }

      set({ userId: user.id, profile: prof as EmployeeProfile, isReady: true });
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
    const { data: prof } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!prof || !prof.is_active) {
      await supabase.auth.signOut();
      throw new Error("Account is pending administrator activation.");
    }
    set({ userId: data.user.id, profile: prof as EmployeeProfile, isReady: true });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ userId: null, profile: null });
  },
}));
