"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Save, Server, RefreshCw, Camera, Trash2, Database, Hash } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BACKEND_API_URL, checkBackendHealth } from "@/lib/backend";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import type { CompanySettings } from "@/lib/types";
import { Badge, Button, Card, Input, LoadingState, PageHeader, Textarea } from "@/components/ui";

export default function SettingsPage() {
  const { profile, userId, can, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [nextLeadNumber, setNextLeadNumber] = useState(1);
  const [backendStatus, setBackendStatus] = useState<"checking" | "connected" | "offline">("checking");
  const [storageMetrics, setStorageMetrics] = useState<{
    loading: boolean;
    totalRows: number;
    avatarKb: number;
    tables: { name: string; count: number }[];
  }>({ loading: true, totalRows: 0, avatarKb: 0, tables: [] });

  const loadStorageMetrics = useCallback(async () => {
    setStorageMetrics((s) => ({ ...s, loading: true }));
    try {
      const supabase = createClient();
      const tableNames = [
        "leads",
        "followups",
        "meetings",
        "clients",
        "quotations",
        "projects",
        "project_tasks",
        "payments",
        "employees",
        "attendance",
        "profiles",
        "activity_logs",
      ];
      const [counts, avatarsRes] = await Promise.all([
        Promise.all(
          tableNames.map(async (name) => {
            const { count } = await supabase.from(name).select("id", { count: "exact", head: true });
            return { name, count: count ?? 0 };
          })
        ),
        supabase.from("profiles").select("avatar_url"),
      ]);
      const totalRows = counts.reduce((sum, t) => sum + t.count, 0);
      const avatarBytes = (avatarsRes.data ?? []).reduce(
        (sum, r: { avatar_url?: string | null }) => sum + (r.avatar_url ? r.avatar_url.length : 0),
        0
      );
      setStorageMetrics({
        loading: false,
        totalRows,
        avatarKb: Math.round((avatarBytes / 1024) * 10) / 10,
        tables: counts,
      });
    } catch {
      setStorageMetrics((s) => ({ ...s, loading: false }));
    }
  }, []);

  useEffect(() => {
    loadStorageMetrics();
  }, [loadStorageMetrics]);

  const testBackend = useCallback(async () => {
    setBackendStatus("checking");
    try {
      const res = await checkBackendHealth();
      setBackendStatus(res?.status === "ok" ? "connected" : "offline");
    } catch {
      setBackendStatus("offline");
    }
  }, []);

  useEffect(() => {
    testBackend();
  }, [testBackend]);

  // My profile
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Company settings
  const [company, setCompany] = useState<CompanySettings>({
    id: 1,
    company_name: "TK Web Development Services",
    address: "",
    phone: "",
    email: "",
    website: "",
    gst_number: "",
    default_tax_rate: 18,
    currency: "INR",
    work_start_time: "09:30",
    work_end_time: "18:30",
    late_grace_minutes: 15,
    default_terms: "",
    default_payment_terms: "",
    lead_prefix: "LD-",
    lead_padding: 5,
  });

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [{ data }, nextNumRes] = await Promise.all([
        supabase.from("company_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.rpc("get_next_lead_number"),
      ]);
      if (data) setCompany(data as CompanySettings);
      if (typeof nextNumRes.data === "number" && nextNumRes.data >= 1) {
        setNextLeadNumber(nextNumRes.data);
      }
      if (profile) {
        setFullName(profile.full_name || "");
        setPhone(profile.phone || "");
        setAvatarUrl(profile.avatar_url || null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Invalid file", "Please select a PNG, JPG, or WebP image.", "warning");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("File too large", "Please choose an image smaller than 5 MB.", "warning");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatarUrl(canvas.toDataURL("image/jpeg", 0.85));
        showToast("Photo ready", "Click Save Profile to apply it.", "info");
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          avatar_url: avatarUrl,
        })
        .eq("id", userId);
      if (error) throw error;
      await refreshAuth();
      showToast("Profile updated", undefined, "success");
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const saveLeadNumbering = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const supabase = createClient();
      const prefix = (company.lead_prefix || "LD-").trim() || "LD-";
      const padding = Math.max(1, Math.min(12, Number(company.lead_padding || 5)));
      const nextNum = Math.max(1, Number(nextLeadNumber || 1));
      const { error } = await supabase.rpc("update_lead_number_settings", {
        p_prefix: prefix,
        p_padding: padding,
        p_next_number: nextNum,
      });
      if (error) throw error;
      showToast("Lead numbering saved", `Next lead code: ${prefix}${String(nextNum).padStart(padding, "0")}`, "success");
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Permission denied", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("company_settings").update({
        company_name: company.company_name,
        address: company.address || null,
        phone: company.phone || null,
        email: company.email || null,
        website: company.website || null,
        gst_number: company.gst_number || null,
        default_tax_rate: Number(company.default_tax_rate),
        currency: company.currency,
        work_start_time: company.work_start_time,
        work_end_time: company.work_end_time,
        late_grace_minutes: Number(company.late_grace_minutes),
        default_terms: company.default_terms || null,
        default_payment_terms: company.default_payment_terms || null,
        lead_prefix: (company.lead_prefix || "LD-").trim() || "LD-",
        lead_padding: Math.max(1, Math.min(12, Number(company.lead_padding || 5))),
        updated_by: userId,
      }).eq("id", 1);
      if (error) throw error;
      showToast("Company settings saved", "Applies to quotations, receipts, and attendance.", "success");
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Permission denied", "error");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading settings..." />;

  return (
    <>
      <PageHeader title="Settings" description="Manage your profile and agency defaults for quotations, receipts, and attendance." />

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#EDEDEA] text-[#29291F]">
            <Server className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#29291F] dark:text-white">Django REST Backend</p>
            <p className="font-mono text-xs text-[#777873]">{BACKEND_API_URL}/api/</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={backendStatus === "connected" ? "success" : backendStatus === "offline" ? "error" : "warning"}>
            {backendStatus === "connected" ? "Connected" : backendStatus === "offline" ? "Offline" : "Checking..."}
          </Badge>
          <Button size="xs" variant="outline" onClick={testBackend} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Test
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 text-sm font-bold text-[#29291F] dark:text-white">My Profile</h2>
        <form onSubmit={saveProfile} className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[20px] border border-[#E3E5E4] bg-[#EDEDEA] flex items-center justify-center text-lg font-extrabold text-[#29291F] dark:border-[#323734] dark:bg-[#282c2a] dark:text-white">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                (fullName || profile?.email || "TK").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="space-y-1.5">
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="xs" variant="outline" onClick={() => fileInputRef.current?.click()} leftIcon={<Camera className="h-3.5 w-3.5" />}>
                  Upload Photo
                </Button>
                {avatarUrl && (
                  <Button type="button" size="xs" variant="ghost" onClick={() => setAvatarUrl(null)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-[#777873]">PNG, JPG, or WebP up to 5 MB. Automatically resized for fast loading.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Email" value={profile?.email || ""} disabled />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>Save Profile</Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#EDEDEA] text-[#29291F] dark:bg-[#282c2a] dark:text-[#f1f3f2]">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#29291F] dark:text-white">Database Usage</h2>
              <p className="text-xs text-[#777873]">Supabase storage quota</p>
            </div>
          </div>
          <Button size="xs" variant="outline" onClick={loadStorageMetrics} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${storageMetrics.loading ? "animate-spin" : ""}`} />}>
            Refresh
          </Button>
        </div>

        {(() => {
          const usedMb = (storageMetrics.avatarKb + storageMetrics.totalRows * 1.5) / 1024;
          const limitMb = 500;
          const pct = Math.min(100, Math.max(0.2, (usedMb / limitMb) * 100));
          const usedLabel = usedMb < 1 ? `${(usedMb * 1024).toFixed(1)} KB` : `${usedMb.toFixed(2)} MB`;
          return (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-bold text-[#29291F] dark:text-white">
                  {storageMetrics.loading ? "Calculating..." : `${usedLabel} used`}
                  <span className="ml-1.5 font-normal text-[#777873]">of {limitMb} MB</span>
                </span>
                <span className="font-semibold text-[#FA4548]">
                  {storageMetrics.loading ? "—" : `${pct < 0.1 ? "<0.1" : pct.toFixed(1)}%`}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDEDEA] dark:bg-[#282c2a]">
                <div
                  className="h-full rounded-full bg-[#FA4548] transition-all duration-300"
                  style={{ width: storageMetrics.loading ? "0%" : `${pct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#777873]">
                {storageMetrics.loading ? "Checking records..." : `${storageMetrics.totalRows} total records · ${storageMetrics.avatarKb} KB avatars`}
              </p>
            </div>
          );
        })()}
      </Card>

      {can("settings", "edit") && (
        <Card>
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#EDEDEA] text-[#29291F] dark:bg-[#282c2a] dark:text-[#f1f3f2]">
              <Hash className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#29291F] dark:text-white">Lead Numbering Settings</h2>
              <p className="text-xs text-[#777873]">Configure prefix and zero-padding for generated lead codes</p>
            </div>
          </div>
          <form onSubmit={saveLeadNumbering} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Lead Prefix"
                value={company.lead_prefix || "LD-"}
                onChange={(e) => setCompany({ ...company, lead_prefix: e.target.value })}
                placeholder="LD-"
              />
              <Input
                label="Next Number"
                type="number"
                min={1}
                value={nextLeadNumber}
                onChange={(e) => setNextLeadNumber(Math.max(1, Number(e.target.value) || 1))}
              />
              <Input
                label="Number Padding"
                type="number"
                min={1}
                max={12}
                value={company.lead_padding ?? 5}
                onChange={(e) => setCompany({ ...company, lead_padding: Number(e.target.value) })}
              />
              <div className="flex flex-col justify-end">
                <div className="flex min-h-[44px] items-center justify-between rounded-[14px] border border-[#E3E5E4] bg-[#EDEDEA]/60 px-3.5 text-xs dark:border-[#323734] dark:bg-[#282c2a]">
                  <span className="text-[#777873]">Next Code</span>
                  <span className="font-mono text-sm font-bold text-[#FA4548]">
                    {(company.lead_prefix || "LD-") + String(Math.max(1, nextLeadNumber)).padStart(Math.max(1, Math.min(12, Number(company.lead_padding || 5))), "0")}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>Save Lead Format</Button>
            </div>
          </form>
        </Card>
      )}

      {can("settings", "edit") && (
        <Card>
          <h2 className="mb-4 text-sm font-bold text-[#29291F] dark:text-white">Company & Quotation Settings</h2>
          <form onSubmit={saveCompany} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Company Name" required value={company.company_name} onChange={(e) => setCompany({ ...company, company_name: e.target.value })} />
              <Input label="Phone" value={company.phone || ""} onChange={(e) => setCompany({ ...company, phone: e.target.value })} />
              <Input label="Email" type="email" value={company.email || ""} onChange={(e) => setCompany({ ...company, email: e.target.value })} />
              <Input label="Website" value={company.website || ""} onChange={(e) => setCompany({ ...company, website: e.target.value })} />
              <Input label="GST Number" value={company.gst_number || ""} onChange={(e) => setCompany({ ...company, gst_number: e.target.value })} />
              <Input label="Default Tax Rate (%)" type="number" min={0} max={50} value={company.default_tax_rate} onChange={(e) => setCompany({ ...company, default_tax_rate: Number(e.target.value) })} />
              <Input label="Work Start Time" type="time" value={company.work_start_time} onChange={(e) => setCompany({ ...company, work_start_time: e.target.value })} />
              <Input label="Work End Time" type="time" value={company.work_end_time} onChange={(e) => setCompany({ ...company, work_end_time: e.target.value })} />
              <Input label="Late Grace (minutes)" type="number" min={0} value={company.late_grace_minutes} onChange={(e) => setCompany({ ...company, late_grace_minutes: Number(e.target.value) })} />
            </div>
            <Input label="Company Address" value={company.address || ""} onChange={(e) => setCompany({ ...company, address: e.target.value })} />
            <Textarea label="Default Terms & Conditions (Quotation)" rows={3} value={company.default_terms || ""} onChange={(e) => setCompany({ ...company, default_terms: e.target.value })} />
            <div className="flex justify-end">
              <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>Save Company Settings</Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
