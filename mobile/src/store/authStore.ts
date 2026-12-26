import { create } from "zustand";
import { supabase } from "@/lib/supabase";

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

export const useAuthStore = create<AuthState>((set) => ({
  userId: null,
  profile: null,
  isReady: false,

  loadSession: async () => {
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
      set({ userId: user.id, profile: (prof as EmployeeProfile) ?? null, isReady: true });
    } catch {
      set({ userId: null, profile: null, isReady: true });
    }
  },

  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) throw new Error(error?.message || "Sign in failed.");
    const { data: prof } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!prof || !prof.is_active) {
      await supabase.auth.signOut();
      throw new Error("Account is pending Super Admin activation.");
    }
    set({ userId: data.user.id, profile: prof as EmployeeProfile, isReady: true });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ userId: null, profile: null });
  },
}));
