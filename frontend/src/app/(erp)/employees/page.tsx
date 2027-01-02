"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Users, UserPlus, Pencil, KeyRound, LayoutGrid, List, Mail, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { DEPARTMENTS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Employee, Role } from "@/lib/types";
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

const EMPLOYMENT_STATUSES = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "On Leave", value: "on_leave" },
  { label: "Terminated", value: "terminated" },
];

type EmployeeWithAvatar = Employee & {
  profile?: { avatar_url?: string | null } | null;
};

export default function EmployeesPage() {
  const { can, hasRole } = useAuth();
  const { showToast } = useToast();
  const isAdmin = hasRole("super_admin") || hasRole("admin");

  const [employees, setEmployees] = useState<EmployeeWithAvatar[]>([]);
  const [view, setView] = useState<"directory" | "list">("directory");
  const [search, setSearch] = useState("");
  const [roles, setRoles] = useState<Role[]>([]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        (e.full_name || "").toLowerCase().includes(q) ||
        (e.email || "").toLowerCase().includes(q) ||
        (e.employee_code || "").toLowerCase().includes(q) ||
        (e.department || "").toLowerCase().includes(q) ||
        (e.designation || "").toLowerCase().includes(q)
    );
  }, [employees, search]);

  const pg = usePaginatedList(filteredEmployees, 10);
  const [isLoading, setIsLoading] = useState(true);

  // Invite modal state
  const [isOpen, setIsOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("Developer");
  const [roleSlug, setRoleSlug] = useState("developer");
  const [joiningDate, setJoiningDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<Employee | null>(null);
  const [editName, setEditName] = useState("");
  const [editMobile, setEditMobile] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editDepartment, setEditDepartment] = useState("Developer");
  const [editStatus, setEditStatus] = useState<Employee["employment_status"]>("active");
  const [editJoiningDate, setEditJoiningDate] = useState("");

  // Password modal state
  const [passwordTarget, setPasswordTarget] = useState<Employee | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [eRes, rRes] = await Promise.all([
        supabase
          .from("employees")
          .select("*, profile:profiles!employees_profile_id_fkey(avatar_url)")
          .order("created_at", { ascending: false }),
        supabase.from("roles").select("*").order("name"),
      ]);
      if (eRes.error) throw eRes.error;
      setEmployees((eRes.data ?? []) as unknown as EmployeeWithAvatar[]);
      setRoles((rRes.data ?? []) as Role[]);
    } catch (err) {
      showToast("Failed to load employees", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/invite-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          mobile: mobile.trim() || undefined,
          designation: designation.trim() || undefined,
          department,
          role_slug: roleSlug,
          joining_date: joiningDate || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to invite employee.");
      showToast("Employee invited!", `Invite email sent to ${email}.`, "success");
      setIsOpen(false);
      setFullName("");
      setEmail("");
      setMobile("");
      setDesignation("");
      await loadData();
    } catch (err) {
      showToast("Invite failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const openEdit = (emp: Employee) => {
    setEditTarget(emp);
    setEditName(emp.full_name || "");
    setEditMobile(emp.mobile || "");
    setEditDesignation(emp.designation || "");
    setEditDepartment(emp.department || "Developer");
    setEditStatus(emp.employment_status || "active");
    setEditJoiningDate(emp.joining_date || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editName.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("employees")
        .update({
          full_name: editName.trim(),
          mobile: editMobile.trim() || null,
          designation: editDesignation.trim() || null,
          department: editDepartment || null,
          employment_status: editStatus,
          joining_date: editJoiningDate || null,
        })
        .eq("id", editTarget.id);
      if (error) throw error;

      if (editTarget.profile_id) {
        await supabase
          .from("profiles")
          .update({
            full_name: editName.trim(),
            phone: editMobile.trim() || null,
            designation: editDesignation.trim() || null,
            department: editDepartment || null,
            is_active: editStatus === "active" || editStatus === "on_leave",
          })
          .eq("id", editTarget.profile_id);
      }

      showToast("Employee updated", editName.trim(), "success");
      setEditTarget(null);
      await loadData();
    } catch (err) {
      showToast("Update failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const openPasswordModal = (emp: Employee) => {
    setPasswordTarget(emp);
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget?.profile_id) {
      showToast("No auth account linked", "This employee does not have a login account yet.", "warning");
      return;
    }
    if (newPassword.length < 8) {
      showToast("Password too short", "Password must be at least 8 characters.", "warning");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("Passwords do not match", "Please re-enter the same password.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/set-employee-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: passwordTarget.profile_id,
          password: newPassword,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to update password.");
      showToast("Password updated!", `${passwordTarget.full_name} can now log in with the new password.`, "success");
      setPasswordTarget(null);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      showToast("Password update failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Employee Management"
        actions={
          <div className="flex items-center gap-2">
            <div className="flex rounded-[12px] border border-[#E3E5E4] bg-white p-0.5 dark:border-[#323734] dark:bg-[#161817]">
              <button
                type="button"
                onClick={() => setView("directory")}
                title="Directory view"
                aria-label="Directory view"
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-semibold ${
                  view === "directory" ? "bg-[#FA4548] text-white" : "text-[#777873] hover:text-[#29291F]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Directory</span>
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                title="Table view"
                aria-label="Table view"
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-xs font-semibold ${
                  view === "list" ? "bg-[#FA4548] text-white" : "text-[#777873] hover:text-[#29291F]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
            {can("employees", "create") && (
              <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<UserPlus className="h-4 w-4" />}>
                Invite Employee
              </Button>
            )}
          </div>
        }
      />

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search name, email, code, department..." />
      {isLoading ? (
        <LoadingState label="Loading employees..." />
      ) : filteredEmployees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No employees found"
          description="Invite your team members with role-based access."
        />
      ) : view === "directory" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {pg.paginatedItems.map((emp) => {
              const avatarUrl = emp.profile?.avatar_url;
              const initials = (emp.full_name || emp.email || "TK").slice(0, 2).toUpperCase();
              return (
                <Card key={emp.id} className="erp-card-hover flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={emp.full_name}
                          className="h-12 w-12 shrink-0 rounded-[14px] border border-[#E3E5E4] object-cover dark:border-[#323734]"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#29291F] text-sm font-extrabold text-white dark:bg-[#FA4548]">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#29291F] dark:text-white">
                          {emp.full_name}
                        </p>
                        <p className="truncate text-[11px] font-mono text-[#777873]">
                          {emp.employee_code}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={emp.employment_status} />
                  </div>

                  <div className="space-y-1 text-xs text-[#777873]">
                    <p className="font-semibold text-[#29291F] dark:text-[#f1f3f2]">
                      {emp.designation || "—"}
                    </p>
                    <p>{emp.department || "—"}</p>
                    <p className="flex items-center gap-1.5 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#A0A19D]" />
                      <span className="truncate">{emp.email}</span>
                    </p>
                    {emp.mobile && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-[#A0A19D]" />
                        <span>{emp.mobile}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-[#E3E5E4] pt-2.5 dark:border-[#323734]">
                    <span className="text-[11px] text-[#A0A19D]">
                      Joined {formatDate(emp.joining_date)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {can("employees", "edit") && (
                        <button
                          type="button"
                          onClick={() => openEdit(emp)}
                          title="Edit employee"
                          aria-label="Edit employee"
                          className="flex h-7 w-7 items-center justify-center rounded-[9px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isAdmin && emp.profile_id && (
                        <button
                          type="button"
                          onClick={() => openPasswordModal(emp)}
                          title="Create / reset password"
                          aria-label="Create or reset password"
                          className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#29291F] text-white hover:bg-[#3a3a2d] dark:bg-[#FA4548]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          <Card className="overflow-hidden p-0">
            <PaginationBar
              page={pg.page}
              pageSize={pg.pageSize}
              totalItems={pg.totalItems}
              onPageChange={pg.setPage}
              onPageSizeChange={pg.setPageSize}
              className="border-t-0"
            />
          </Card>
        </div>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Department</th>
                  <th className="p-3.5">Designation</th>
                  <th className="p-3.5">Joined</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        {emp.profile?.avatar_url ? (
                          <img
                            src={emp.profile.avatar_url}
                            alt={emp.full_name}
                            className="h-9 w-9 shrink-0 rounded-[10px] border border-[#E3E5E4] object-cover dark:border-[#323734]"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#29291F] text-xs font-bold text-white dark:bg-[#FA4548]">
                            {(emp.full_name || emp.email || "TK").slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-[#29291F] dark:text-white">{emp.full_name}</p>
                          <p className="text-xs text-[#777873]">{emp.employee_code} · {emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-xs">{emp.department || "—"}</td>
                    <td className="p-3.5 text-xs">{emp.designation || "—"}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(emp.joining_date)}</td>
                    <td className="p-3.5"><StatusBadge status={emp.employment_status} /></td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {can("employees", "edit") && (
                          <button
                            type="button"
                            onClick={() => openEdit(emp)}
                            title="Edit employee"
                            aria-label="Edit employee"
                            className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2] dark:hover:bg-[#282c2a]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isAdmin && emp.profile_id && (
                          <button
                            type="button"
                            onClick={() => openPasswordModal(emp)}
                            title="Create / reset password"
                            aria-label="Create or reset password"
                            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#29291F] text-white hover:bg-[#3a3a2d] dark:bg-[#FA4548] dark:hover:bg-[#e5393c]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}

      {/* Invite Employee Modal */}
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Invite New Employee">
        <form onSubmit={handleInvite} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input
              label="Mobile"
              type="tel"
              inputMode="numeric"
              maxLength={15}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 15))}
            />
            <Input label="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Full-Stack Developer" />
            <Select label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} options={DEPARTMENTS.map((d) => ({ label: d, value: d }))} />
            <Select label="Assigned Role" value={roleSlug} onChange={(e) => setRoleSlug(e.target.value)} options={roles.map((r) => ({ label: r.name, value: r.slug }))} />
            <Input label="Joining Date" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Send Invite</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal isOpen={editTarget !== null} onClose={() => setEditTarget(null)} title="Edit Employee">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Full Name" required value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Input label="Email" value={editTarget?.email || ""} disabled />
            <Input
              label="Mobile"
              type="tel"
              inputMode="numeric"
              maxLength={15}
              value={editMobile}
              onChange={(e) => setEditMobile(e.target.value.replace(/\D/g, "").slice(0, 15))}
            />
            <Input label="Designation" value={editDesignation} onChange={(e) => setEditDesignation(e.target.value)} />
            <Select label="Department" value={editDepartment} onChange={(e) => setEditDepartment(e.target.value)} options={DEPARTMENTS.map((d) => ({ label: d, value: d }))} />
            <Select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as Employee["employment_status"])} options={EMPLOYMENT_STATUSES} />
            <Input label="Joining Date" type="date" value={editJoiningDate} onChange={(e) => setEditJoiningDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Set / Create Password Modal */}
      <Modal isOpen={passwordTarget !== null} onClose={() => setPasswordTarget(null)} title="Create / Reset Password" size="sm">
        <form onSubmit={handleSetPassword} className="space-y-4">
          <Input label="Employee Email" value={passwordTarget?.email || ""} disabled />
          <Input
            label="New Password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 characters"
          />
          <Input
            label="Confirm Password"
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPasswordTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Password</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
