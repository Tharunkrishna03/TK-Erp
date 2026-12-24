"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  AuthContextValue,
  ErpModule,
  PermissionAction,
  Role,
  UserProfile,
} from "@/lib/types";

const AuthContext = createContext<AuthContextValue>({
  userId: null,
  profile: null,
  roles: [],
  permissions: new Set<string>(),
  isLoading: true,
  hasRole: () => false,
  can: () => false,
  refreshAuth: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  const loadAuth = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setIsLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user ?? null;

      if (!user) {
        setUserId(null);
        setProfile(null);
        setRoles([]);
        setPermissions(new Set());
        setIsLoading(false);
        return;
      }

      setUserId(user.id);

      const { data: profileData, error: profileErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (profileErr) {
        // Keep current state rather than blinking to empty on transient errors
        console.error("Profile fetch error:", profileErr.message);
        setProfile(null);
        setRoles([]);
        setPermissions(new Set());
        setIsLoading(false);
        return;
      }

      setProfile((profileData as UserProfile) ?? null);

      const { data: userRoleRows } = await supabase
        .from("user_roles")
        .select("role:roles(id, slug, name, description, is_system)")
        .eq("user_id", user.id);

      const loadedRoles: Role[] = (userRoleRows ?? [])
        .map((row: { role?: Role | Role[] | null }) =>
          Array.isArray(row.role) ? row.role[0] : row.role
        )
        .filter((r): r is Role => Boolean(r));
      setRoles(loadedRoles);

      const isSuperAdmin = loadedRoles.some((r) => r.slug === "super_admin");
      if (isSuperAdmin) {
        setPermissions(new Set(["*:*"]));
      } else if (loadedRoles.length > 0) {
        const roleIds = loadedRoles.map((r) => r.id);
        const { data: rpRows } = await supabase
          .from("role_permissions")
          .select("permission:permissions(module, action)")
          .in("role_id", roleIds);

        const perms = new Set<string>();
        for (const row of rpRows ?? []) {
          const p = Array.isArray(row.permission) ? row.permission[0] : row.permission;
          if (p?.module && p?.action) {
            perms.add(`${p.module}:${p.action}`);
          }
        }
        setPermissions(perms);
      } else {
        setPermissions(new Set());
      }
    } catch {
      setProfile(null);
      setRoles([]);
      setPermissions(new Set());
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuth();
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        loadAuth();
      }
    });
    return () => subscription.unsubscribe();
  }, [loadAuth]);

  const hasRole = useCallback(
    (slug: string) => roles.some((r) => r.slug === slug),
    [roles]
  );

  const can = useCallback(
    (module: ErpModule, action: PermissionAction = "view") => {
      if (!profile?.is_active) return false;
      if (permissions.has("*:*") || hasRole("super_admin")) return true;
      return permissions.has(`${module}:${action}`);
    },
    [permissions, hasRole, profile]
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    setUserId(null);
    setProfile(null);
    setRoles([]);
    setPermissions(new Set());
    router.push("/login");
    router.refresh();
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        userId,
        profile,
        roles,
        permissions,
        isLoading,
        hasRole,
        can,
        refreshAuth: loadAuth,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
