"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Users, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { DEPARTMENTS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Employee, Role } from "@/lib/types";
import { Button, Card, EmptyState, Input, LoadingState, Modal, PageHeader, Select, StatusBadge } from "@/components/ui";

export default function EmployeesPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("Developer");
  const [roleSlug, setRoleSlug] = useState("developer");
  const [joiningDate, setJoiningDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [eRes, rRes] = await Promise.all([
        supabase.from("employees").select("*").order("created_at", { ascending: false }),
        supabase.from("roles").select("*").order("name"),
      ]);
      if (eRes.error) throw eRes.error;
      setEmployees((eRes.data ?? []) as Employee[]);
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
      setFullName(""); setEmail(""); setMobile(""); setDesignation("");
      await loadData();
    } catch (err) {
      showToast("Invite failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Employee Management"
        description="Manage authorized agency staff, departments, and roles."
        actions={can("employees", "create") ? <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<UserPlus className="h-4 w-4" />}>Invite Employee</Button> : undefined}
      />

      {isLoading ? (
        <LoadingState label="Loading employees..." />
      ) : employees.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="No employees yet" description="Invite your team members with role-based access." />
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
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5">
                      <p className="font-semibold text-[#29291F] dark:text-white">{emp.full_name}</p>
                      <p className="text-xs text-[#777873]">{emp.employee_code} · {emp.email}</p>
                    </td>
                    <td className="p-3.5 text-xs">{emp.department || "—"}</td>
                    <td className="p-3.5 text-xs">{emp.designation || "—"}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(emp.joining_date)}</td>
                    <td className="p-3.5"><StatusBadge status={emp.employment_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Invite New Employee" description="Sends an authorized invite email via Supabase Admin API.">
        <form onSubmit={handleInvite} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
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
    </>
  );
}
