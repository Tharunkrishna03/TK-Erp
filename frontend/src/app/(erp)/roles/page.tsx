"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { ALL_ACTIONS, ALL_MODULES } from "@/lib/constants";
import type { Permission, Role } from "@/lib/types";
import { Card, LoadingState, PageHeader } from "@/components/ui";

export default function RolesPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [granted, setGranted] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  const loadBase = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [rRes, pRes] = await Promise.all([
        supabase.from("roles").select("*").order("name"),
        supabase.from("permissions").select("*"),
      ]);
      const loadedRoles = (rRes.data ?? []) as Role[];
      setRoles(loadedRoles);
      setPermissions((pRes.data ?? []) as Permission[]);
      if (loadedRoles.length > 0 && !selectedRoleId) {
        setSelectedRoleId(loadedRoles.find((r) => r.slug !== "super_admin")?.id || loadedRoles[0].id);
      }
    } finally {
      setIsLoading(false);
    }
  }, [selectedRoleId]);

  const loadRolePerms = useCallback(async (roleId: string) => {
    if (!roleId) return;
    const supabase = createClient();
    const { data } = await supabase.from("role_permissions").select("permission_id").eq("role_id", roleId);
    setGranted(new Set((data ?? []).map((row) => row.permission_id)));
  }, []);

  useEffect(() => { loadBase(); }, [loadBase]);
  useEffect(() => { loadRolePerms(selectedRoleId); }, [selectedRoleId, loadRolePerms]);

  const togglePermission = async (permissionId: string) => {
    const selectedRole = roles.find((r) => r.id === selectedRoleId);
    if (!selectedRole || selectedRole.slug === "super_admin") return;
    if (!hasRole("super_admin") && !hasRole("admin")) {
      showToast("Permission denied", "Only admins can modify role permissions.", "error");
      return;
    }
    const supabase = createClient();
    const hasIt = granted.has(permissionId);
    if (hasIt) {
      const { error } = await supabase.from("role_permissions").delete().eq("role_id", selectedRoleId).eq("permission_id", permissionId);
      if (error) { showToast("Update failed", error.message, "error"); return; }
      const next = new Set(granted); next.delete(permissionId); setGranted(next);
    } else {
      const { error } = await supabase.from("role_permissions").insert({ role_id: selectedRoleId, permission_id: permissionId });
      if (error) { showToast("Update failed", error.message, "error"); return; }
      const next = new Set(granted); next.add(permissionId); setGranted(next);
    }
    showToast("Permissions updated", undefined, "success");
  };

  if (isLoading) return <LoadingState label="Loading role matrix..." />;
  const activeRole = roles.find((r) => r.id === selectedRoleId);

  return (
    <>
      <PageHeader title="Role & Permission Management" description="Configure module-level and action-level access enforced by PostgreSQL RLS." />
      <div className="flex flex-wrap gap-2">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedRoleId(r.id)}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-all ${
              selectedRoleId === r.id ? "border-[#FA4548] bg-[#FA4548] text-white" : "border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817] dark:text-slate-200"
            }`}
          >
            {r.name}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
              <tr>
                <th className="p-3.5">Module</th>
                {ALL_ACTIONS.map((a) => <th key={a} className="p-3.5 text-center">{a}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
              {ALL_MODULES.map((m) => (
                <tr key={m.id}>
                  <td className="p-3.5 font-semibold text-[#29291F] dark:text-white">{m.label}</td>
                  {ALL_ACTIONS.map((a) => {
                    const perm = permissions.find((p) => p.module === m.id && p.action === a);
                    const checked = activeRole?.slug === "super_admin" || (perm ? granted.has(perm.id) : false);
                    return (
                      <td key={a} className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={activeRole?.slug === "super_admin" || !perm}
                          onChange={() => perm && togglePermission(perm.id)}
                          className="h-4 w-4 rounded text-[#FA4548]"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
