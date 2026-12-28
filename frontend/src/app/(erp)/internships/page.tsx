"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, GraduationCap, Plus, Printer, Star, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { formatDate } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  KPICard,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { SearchInput } from "@/components/ui/TableToolbar";

type TabId = "programs" | "applications" | "interns" | "evaluations" | "certificates";

const APP_STATUSES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
  "Withdrawn",
];

interface ProgramRow {
  id: string;
  program_code: string;
  title: string;
  department?: string | null;
  domain?: string | null;
  internship_type: string;
  duration_label: string;
  vacancies: number;
  is_paid: boolean;
  stipend_amount: number;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  mentor?: { full_name: string } | null;
}

interface AppRow {
  id: string;
  program_id?: string | null;
  candidate_name: string;
  email: string;
  mobile?: string | null;
  college?: string | null;
  degree?: string | null;
  status: string;
  program?: { title: string } | null;
}

interface InternRow {
  id: string;
  intern_code: string;
  profile_id: string;
  department?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  progress_percentage: number;
  status: string;
  profile?: { full_name: string; email: string } | null;
  program?: { title: string; duration_label: string } | null;
  mentor?: { full_name: string } | null;
}

interface EvalRow {
  id: string;
  intern_id: string;
  final_score: number;
  feedback?: string | null;
  evaluated_at: string;
  intern?: { intern_code: string; profile?: { full_name: string } | null } | null;
}

interface CertRow {
  id: string;
  certificate_number: string;
  intern_id: string;
  intern_name: string;
  program_title: string;
  department?: string | null;
  duration_label?: string | null;
  issue_date: string;
}

export default function InternshipsPage() {
  const { userId, hasRole } = useAuth();
  const { showToast } = useToast();
  const isAdminHr = hasRole("super_admin") || hasRole("admin") || hasRole("hr_manager");
  const isMentor = hasRole("mentor");

  const [tab, setTab] = useState<TabId>("programs");
  const [search, setSearch] = useState("");
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [interns, setInterns] = useState<InternRow[]>([]);
  const [evals, setEvals] = useState<EvalRow[]>([]);
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [profiles, setProfiles] = useState<{ id: string; full_name: string; email: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Program modal
  const [isProgOpen, setIsProgOpen] = useState(false);
  const [pTitle, setPTitle] = useState("");
  const [pDept, setPDept] = useState("Developer");
  const [pDomain, setPDomain] = useState("");
  const [pType, setPType] = useState("Online");
  const [pDuration, setPDuration] = useState("3 Months");
  const [pVacancies, setPVacancies] = useState("5");
  const [pMentor, setPMentor] = useState("");
  const [pDesc, setPDesc] = useState("");

  // Evaluation modal
  const [evalTarget, setEvalTarget] = useState<InternRow | null>(null);
  const [scores, setScores] = useState({ tech: 8, comm: 8, prob: 8, att: 8, task: 8, prof: 8 });
  const [evalFeedback, setEvalFeedback] = useState("");

  // Certificate print preview
  const [previewCert, setPreviewCert] = useState<CertRow | null>(null);

  // Add Application modal
  const [isAppOpen, setIsAppOpen] = useState(false);
  const [aName, setAName] = useState("");
  const [aEmail, setAEmail] = useState("");
  const [aMobile, setAMobile] = useState("");
  const [aProgram, setAProgram] = useState("");
  const [aCollege, setACollege] = useState("");
  const [aDegree, setADegree] = useState("");
  const [aDept, setADept] = useState("");
  const [aGradYear, setAGradYear] = useState("");
  const [aSkills, setASkills] = useState("");
  const [aResumeUrl, setAResumeUrl] = useState("");
  const [aStatus, setAStatus] = useState("Applied");

  // Onboard selected candidate modal
  const [onboardTarget, setOnboardTarget] = useState<AppRow | null>(null);
  const [obMentor, setObMentor] = useState("");
  const [obDept, setObDept] = useState("Developer");
  const [obStart, setObStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [obEnd, setObEnd] = useState("");

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [pr, ap, it, ev, ct, pf] = await Promise.all([
        supabase.from("internship_programs").select("*, mentor:profiles!internship_programs_mentor_id_fkey(full_name)").order("created_at", { ascending: false }),
        isAdminHr ? supabase.from("internship_applications").select("*, program:internship_programs(title)").order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
        supabase.from("intern_profiles").select("*, profile:profiles!intern_profiles_profile_id_fkey(full_name, email), program:internship_programs(title, duration_label), mentor:profiles!intern_profiles_mentor_id_fkey(full_name)").order("created_at", { ascending: false }),
        supabase.from("internship_evaluations").select("*, intern:intern_profiles(intern_code, profile:profiles!intern_profiles_profile_id_fkey(full_name))").order("evaluated_at", { ascending: false }),
        supabase.from("internship_certificates").select("*").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name, email").eq("is_active", true).order("full_name"),
      ]);
      setPrograms((pr.data ?? []) as unknown as ProgramRow[]);
      setApps((ap.data ?? []) as unknown as AppRow[]);
      setInterns((it.data ?? []) as unknown as InternRow[]);
      setEvals((ev.data ?? []) as unknown as EvalRow[]);
      setCerts((ct.data ?? []) as CertRow[]);
      setProfiles((pf.data ?? []) as { id: string; full_name: string; email: string }[]);
    } catch (err) {
      showToast("Load failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [isAdminHr, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("internship_programs").insert({
        title: pTitle.trim(),
        department: pDept,
        domain: pDomain.trim() || null,
        internship_type: pType,
        duration_label: pDuration,
        vacancies: Math.max(1, Number(pVacancies || 1)),
        mentor_id: pMentor || null,
        description: pDesc.trim() || null,
        created_by: userId,
      });
      if (error) throw error;
      showToast("Program created", pTitle.trim(), "success");
      setIsProgOpen(false);
      setPTitle("");
      setPDomain("");
      setPDesc("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const updateAppStatus = async (id: string, status: string) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("internship_applications")
      .update({ status, reviewed_by: userId })
      .eq("id", id);
    if (error) {
      showToast("Update failed", error.message, "error");
      return;
    }
    showToast("Application updated", status, "success");
    await loadData();
  };

  const handleSaveApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim() || !aEmail.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("internship_applications").insert({
        program_id: aProgram || null,
        candidate_name: aName.trim(),
        email: aEmail.trim().toLowerCase(),
        mobile: aMobile.trim() || null,
        college: aCollege.trim() || null,
        degree: aDegree.trim() || null,
        department: aDept.trim() || null,
        graduation_year: aGradYear ? Number(aGradYear) : null,
        skills: aSkills.trim() || null,
        resume_url: aResumeUrl.trim() || null,
        status: aStatus,
        reviewed_by: userId,
      });
      if (error) throw error;
      showToast("Application added", aName.trim(), "success");
      setIsAppOpen(false);
      setAName("");
      setAEmail("");
      setAMobile("");
      setAProgram("");
      setACollege("");
      setADegree("");
      setADept("");
      setAGradYear("");
      setASkills("");
      setAResumeUrl("");
      setAStatus("Applied");
      setTab("applications");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleOnboardIntern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardTarget) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const existing = profiles.find(
        (p) => p.email.toLowerCase() === onboardTarget.email.toLowerCase()
      );
      let profileId = existing?.id || "";

      if (!profileId) {
        const res = await fetch("/api/admin/invite-user", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: onboardTarget.email,
            full_name: onboardTarget.candidate_name,
            role_slug: "intern",
            designation: "Intern",
            department: obDept,
            mobile: onboardTarget.mobile || undefined,
            joining_date: obStart || undefined,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.user_id) {
          throw new Error(payload.error || "Failed to invite intern user.");
        }
        profileId = payload.user_id;
      }

      const { error } = await supabase.from("intern_profiles").insert({
        profile_id: profileId,
        application_id: onboardTarget.id,
        program_id: onboardTarget.program_id || null,
        mentor_id: obMentor || null,
        department: obDept,
        start_date: obStart || null,
        end_date: obEnd || null,
        status: "Active",
      });
      if (error) throw error;

      showToast("Intern onboarded!", onboardTarget.candidate_name, "success");
      setOnboardTarget(null);
      setObMentor("");
      setObEnd("");
      setTab("interns");
      await loadData();
    } catch (err) {
      showToast("Onboarding failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTarget) return;
    const avg = ((scores.tech + scores.comm + scores.prob + scores.att + scores.task + scores.prof) / 6) * 10;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("internship_evaluations").insert({
        intern_id: evalTarget.id,
        mentor_id: userId,
        technical_score: scores.tech,
        communication_score: scores.comm,
        problem_solving_score: scores.prob,
        attendance_score: scores.att,
        task_completion_score: scores.task,
        professionalism_score: scores.prof,
        final_score: Math.round(avg * 100) / 100,
        feedback: evalFeedback.trim() || null,
      });
      if (error) throw error;
      showToast("Evaluation submitted", `Final score: ${avg.toFixed(1)}%`, "success");
      setEvalTarget(null);
      setEvalFeedback("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const issueCertificate = async (intern: InternRow) => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("internship_certificates")
        .insert({
          intern_id: intern.id,
          intern_name: intern.profile?.full_name || intern.intern_code,
          program_title: intern.program?.title || "Web Development Internship",
          department: intern.department || "Development",
          duration_label: intern.program?.duration_label || "3 Months",
          issued_by: userId,
        })
        .select("*")
        .single();
      if (error) throw error;
      await supabase.from("intern_profiles").update({ status: "Completed", progress_percentage: 100 }).eq("id", intern.id);
      showToast("Certificate issued!", data.certificate_number, "success");
      await loadData();
    } catch (err) {
      showToast("Certificate failed", err instanceof Error ? err.message : "Error", "error");
    }
  };

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return programs;
    return programs.filter((p) => `${p.title} ${p.program_code} ${p.domain ?? ""} ${p.department ?? ""}`.toLowerCase().includes(q));
  }, [programs, search]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter((a) => `${a.candidate_name} ${a.email} ${a.college ?? ""} ${a.status}`.toLowerCase().includes(q));
  }, [apps, search]);

  const filteredInterns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return interns;
    return interns.filter((it) => `${it.intern_code} ${it.profile?.full_name ?? ""} ${it.program?.title ?? ""} ${it.status}`.toLowerCase().includes(q));
  }, [interns, search]);

  const filteredEvals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return evals;
    return evals.filter((ev) => `${ev.intern?.profile?.full_name ?? ""} ${ev.intern?.intern_code ?? ""} ${ev.feedback ?? ""}`.toLowerCase().includes(q));
  }, [evals, search]);

  const filteredCerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return certs;
    return certs.filter((c) => `${c.intern_name} ${c.certificate_number} ${c.program_title}`.toLowerCase().includes(q));
  }, [certs, search]);

  return (
    <>
      <PageHeader
        title="Internship Management"
        actions={
          isAdminHr ? (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setIsAppOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Add Application
              </Button>
              <Button size="sm" onClick={() => setIsProgOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                New Program
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPICard title="Programs" value={programs.length} icon={<GraduationCap className="h-5 w-5" />} />
        <KPICard title="Applications" value={apps.length} icon={<Users className="h-5 w-5" />} />
        <KPICard title="Active Interns" value={interns.filter((i) => i.status === "Active").length} icon={<Star className="h-5 w-5" />} />
        <KPICard highlight title="Certificates Issued" value={certs.length} icon={<Award className="h-5 w-5" />} />
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-[#E3E5E4] dark:border-[#323734]">
        {([
          { id: "programs", label: "Programs" },
          ...(isAdminHr ? [{ id: "applications", label: `Applications (${apps.length})` }] : []),
          { id: "interns", label: `Interns (${interns.length})` },
          { id: "evaluations", label: "Evaluations" },
          { id: "certificates", label: "Certificates" },
        ] as { id: TabId; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold ${
              tab === t.id ? "border-[#FA4548] text-[#FA4548]" : "border-transparent text-[#777873] hover:text-[#29291F]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <SearchInput value={search} onChange={setSearch} placeholder="Search programs, candidates, interns, certificates..." />

      {isLoading ? (
        <LoadingState label="Loading internships..." />
      ) : tab === "programs" ? (
        filteredPrograms.length === 0 ? (
          <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="No internship programs found" description="Create your first internship track." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredPrograms.map((p) => (
              <Card key={p.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#29291F] dark:text-white">{p.title}</p>
                    <p className="text-xs text-[#777873]">{p.program_code} · {p.duration_label} · {p.internship_type}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <p className="text-xs text-[#777873]">Vacancies: {p.vacancies} · Mentor: {p.mentor?.full_name || "Unassigned"}</p>
              </Card>
            ))}
          </div>
        )
      ) : tab === "applications" ? (
        filteredApps.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No applications found" description="Candidate applications will appear here." />
        ) : (
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873]">
                  <tr>
                    <th className="p-3.5">Candidate</th>
                    <th className="p-3.5">Program</th>
                    <th className="p-3.5">College</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E5E4]">
                  {filteredApps.map((a) => (
                    <tr key={a.id}>
                      <td className="p-3.5"><p className="font-semibold">{a.candidate_name}</p><p className="text-xs text-[#777873]">{a.email}</p></td>
                      <td className="p-3.5 text-xs">{a.program?.title || "—"}</td>
                      <td className="p-3.5 text-xs">{a.college || "—"}</td>
                      <td className="p-3.5">
                        <select value={a.status} onChange={(e) => updateAppStatus(a.id, e.target.value)} className="rounded-[10px] border border-[#E3E5E4] bg-white px-2.5 py-1 text-xs">
                          {APP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="p-3.5 text-right">
                        {a.status === "Selected" && (
                          <Button size="xs" onClick={() => setOnboardTarget(a)}>
                            Onboard
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : tab === "interns" ? (
        filteredInterns.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No interns found" description="Onboarded interns linked to TK Employee appear here." />
        ) : (
          <Card className="divide-y divide-[#E3E5E4] p-0">
            {filteredInterns.map((it) => (
              <div key={it.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold">{it.profile?.full_name || it.intern_code}</p>
                    <StatusBadge status={it.status} />
                  </div>
                  <p className="text-xs text-[#777873]">{it.intern_code} · {it.program?.title || "Internship"} · Mentor: {it.mentor?.full_name || "Unassigned"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(isAdminHr || isMentor) && (
                    <Button size="xs" variant="outline" onClick={() => setEvalTarget(it)}>Evaluate</Button>
                  )}
                  {isAdminHr && it.status !== "Completed" && (
                    <Button size="xs" onClick={() => issueCertificate(it)}>Issue Certificate</Button>
                  )}
                </div>
              </div>
            ))}
          </Card>
        )
      ) : tab === "evaluations" ? (
        filteredEvals.length === 0 ? (
          <EmptyState icon={<Star className="h-6 w-6" />} title="No evaluations found" description="Mentors can evaluate interns from the Interns tab." />
        ) : (
          <Card className="divide-y divide-[#E3E5E4] p-0">
            {filteredEvals.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-bold text-sm">{ev.intern?.profile?.full_name || ev.intern?.intern_code}</p>
                  <p className="text-xs text-[#777873]">{ev.feedback || "Evaluated"}</p>
                </div>
                <Badge variant="success">{ev.final_score}%</Badge>
              </div>
            ))}
          </Card>
        )
      ) : filteredCerts.length === 0 ? (
        <EmptyState icon={<Award className="h-6 w-6" />} title="No certificates found" description="Issue a completion certificate from the Interns tab." />
      ) : (
        <Card className="divide-y divide-[#E3E5E4] p-0">
          {filteredCerts.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="font-bold text-sm">{c.intern_name}</p>
                <p className="text-xs text-[#777873]">{c.certificate_number} · {c.program_title} · {formatDate(c.issue_date)}</p>
              </div>
              <Button size="xs" variant="outline" onClick={() => setPreviewCert(c)} leftIcon={<Printer className="h-3.5 w-3.5" />}>
                PDF
              </Button>
            </div>
          ))}
        </Card>
      )}

      {/* Add Candidate Application Modal */}
      <Modal isOpen={isAppOpen} onClose={() => setIsAppOpen(false)} title="Add Candidate Application" size="lg">
        <form onSubmit={handleSaveApplication} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Candidate Name" required value={aName} onChange={(e) => setAName(e.target.value)} placeholder="Full name" />
            <Input label="Email" type="email" required value={aEmail} onChange={(e) => setAEmail(e.target.value)} placeholder="candidate@example.com" />
            <Input
              label="Mobile"
              type="tel"
              inputMode="numeric"
              maxLength={15}
              value={aMobile}
              onChange={(e) => setAMobile(e.target.value.replace(/\D/g, "").slice(0, 15))}
              placeholder="Digits only"
            />
            <Select
              label="Preferred Program"
              placeholder="Select program"
              value={aProgram}
              onChange={(e) => setAProgram(e.target.value)}
              options={programs.map((p) => ({ label: p.title, value: p.id }))}
            />
            <Input label="College / University" value={aCollege} onChange={(e) => setACollege(e.target.value)} />
            <Input label="Degree" value={aDegree} onChange={(e) => setADegree(e.target.value)} placeholder="e.g. B.E / BCA / MCA" />
            <Input label="Department" value={aDept} onChange={(e) => setADept(e.target.value)} placeholder="e.g. Computer Science" />
            <Input label="Graduation Year" type="number" min={2000} max={2035} value={aGradYear} onChange={(e) => setAGradYear(e.target.value)} placeholder="2026" />
            <Input label="Skills" value={aSkills} onChange={(e) => setASkills(e.target.value)} placeholder="React, Node.js, Python" />
            <Select label="Status" value={aStatus} onChange={(e) => setAStatus(e.target.value)} options={APP_STATUSES.map((s) => ({ label: s, value: s }))} />
          </div>
          <Input label="Resume URL (optional)" type="url" value={aResumeUrl} onChange={(e) => setAResumeUrl(e.target.value)} placeholder="https://drive.google.com/..." />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsAppOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Application</Button>
          </div>
        </form>
      </Modal>

      {/* Onboard Selected Intern Modal */}
      <Modal isOpen={onboardTarget !== null} onClose={() => setOnboardTarget(null)} title="Onboard Intern">
        <form onSubmit={handleOnboardIntern} className="space-y-4">
          <div className="rounded-[14px] bg-[#EDEDEA]/60 p-3 text-xs">
            <p className="font-bold text-[#29291F]">{onboardTarget?.candidate_name}</p>
            <p className="text-[#777873]">{onboardTarget?.email} · {onboardTarget?.program?.title || "Internship"}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Department" value={obDept} onChange={(e) => setObDept(e.target.value)} />
            <Select label="Assign Mentor" placeholder="Select mentor" value={obMentor} onChange={(e) => setObMentor(e.target.value)} options={profiles.map((u) => ({ label: u.full_name || u.email, value: u.id }))} />
            <Input label="Start Date" type="date" value={obStart} onChange={(e) => setObStart(e.target.value)} />
            <Input label="End Date" type="date" value={obEnd} onChange={(e) => setObEnd(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOnboardTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Onboard &amp; Grant Access</Button>
          </div>
        </form>
      </Modal>

      {/* New Program Modal */}
      <Modal isOpen={isProgOpen} onClose={() => setIsProgOpen(false)} title="Create Internship Program">
        <form onSubmit={handleSaveProgram} className="space-y-4">
          <Input label="Program Title" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="e.g. Full-Stack Web Development Internship" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Department" value={pDept} onChange={(e) => setPDept(e.target.value)} />
            <Input label="Technology / Domain" value={pDomain} onChange={(e) => setPDomain(e.target.value)} placeholder="Next.js, Django, Supabase" />
            <Select label="Type" value={pType} onChange={(e) => setPType(e.target.value)} options={["Online", "Offline", "Hybrid"].map((x) => ({ label: x, value: x }))} />
            <Select label="Duration" value={pDuration} onChange={(e) => setPDuration(e.target.value)} options={["1 Month", "2 Months", "3 Months", "6 Months"].map((x) => ({ label: x, value: x }))} />
            <Input label="Vacancies" type="number" min={1} value={pVacancies} onChange={(e) => setPVacancies(e.target.value)} />
            <Select label="Assign Mentor" placeholder="Select mentor" value={pMentor} onChange={(e) => setPMentor(e.target.value)} options={profiles.map((u) => ({ label: u.full_name || u.email, value: u.id }))} />
          </div>
          <Textarea label="Description" rows={2} value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsProgOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Program</Button>
          </div>
        </form>
      </Modal>

      {/* Evaluate Intern Modal */}
      <Modal isOpen={evalTarget !== null} onClose={() => setEvalTarget(null)} title="Evaluate Intern">
        <form onSubmit={handleSaveEvaluation} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([
              ["tech", "Technical (0-10)"],
              ["comm", "Communication"],
              ["prob", "Problem Solving"],
              ["att", "Attendance"],
              ["task", "Task Completion"],
              ["prof", "Professionalism"],
            ] as const).map(([key, label]) => (
              <Input
                key={key}
                label={label}
                type="number"
                min={0}
                max={10}
                value={scores[key]}
                onChange={(e) => setScores({ ...scores, [key]: Math.min(10, Math.max(0, Number(e.target.value))) })}
              />
            ))}
          </div>
          <Textarea label="Mentor Feedback" rows={3} value={evalFeedback} onChange={(e) => setEvalFeedback(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEvalTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Submit Evaluation</Button>
          </div>
        </form>
      </Modal>

      {/* A4 Printable Certificate */}
      {previewCert && (
        <div className="print-modal-wrapper fixed inset-0 z-50 overflow-y-auto bg-[#29291F]/70 p-4">
          <div className="no-print mx-auto mb-3 flex max-w-[210mm] justify-end gap-2">
            <Button size="sm" onClick={() => window.print()} leftIcon={<Printer className="h-4 w-4" />}>Print / Save PDF</Button>
            <Button size="sm" variant="outline" onClick={() => setPreviewCert(null)}>Close</Button>
          </div>
          <div className="print-only-area print-keep-border mx-auto max-w-[210mm] rounded-xl border-8 border-[#29291F] bg-white p-12 text-center text-[#29291F] shadow-2xl">
            <img src="/logo.png" alt="TK Infotechsoft" className="mx-auto mb-4 h-20 w-20 object-contain" />
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#FA4548]">Certificate of Completion</p>
            <h2 className="mt-3 text-3xl font-extrabold">TK Infotechsoft</h2>
            <p className="mt-1 text-xs font-medium text-[#777873]">(Training partner of MC TECH INDUSTRIAL SCHOOL)</p>
            <p className="mt-8 text-sm text-[#777873]">This is to certify that</p>
            <p className="mt-2 text-3xl font-black text-[#29291F]">{previewCert.intern_name}</p>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-relaxed text-[#777873]">
              has successfully completed the <strong>{previewCert.program_title}</strong> ({previewCert.duration_label}) in the{" "}
              <strong>{previewCert.department || "Development"}</strong> department.
            </p>
            <div className="mt-12 flex items-end justify-between border-t border-[#E3E5E4] pt-6 text-xs">
              <div className="text-left">
                <p className="font-mono font-bold">{previewCert.certificate_number}</p>
                <p className="text-[#777873]">Issued: {formatDate(previewCert.issue_date)}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">Authorized Signatory</p>
                <p className="text-[#777873]">TK Infotechsoft</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

