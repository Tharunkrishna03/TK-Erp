"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Target,
  Globe,
  PhoneCall,
  Calendar,
  FileText,
  FolderKanban,
  CreditCard,
  Plus,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatCurrency, formatDate, todayIso } from "@/lib/utils";
import { Button, Card, KPICard, LoadingState, PageHeader, StatusBadge } from "@/components/ui";
import type { Followup, Lead, Meeting, Project, Quotation } from "@/lib/types";

const CHART_COLORS = ["#FA4548", "#29291F", "#399B72", "#E9A23B", "#777873", "#A0A19D"];

export default function DashboardPage() {
  const { profile, can } = useAuth();
  const [stats, setStats] = useState({
    totalLeads: 0,
    newLeads: 0,
    noWebsiteLeads: 0,
    interestedLeads: 0,
    followupsPending: 0,
    meetingsScheduled: 0,
    quotationsSent: 0,
    projectsRunning: 0,
    totalRevenue: 0,
    pendingPayments: 0,
  });
  const [recentLeads, setRecentLeads] = useState<Lead[]>([]);
  const [upcomingFollowups, setUpcomingFollowups] = useState<Followup[]>([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState<Meeting[]>([]);
  const [pendingQuotations, setPendingQuotations] = useState<Quotation[]>([]);
  const [projectDeadlines, setProjectDeadlines] = useState<Project[]>([]);
  const [monthlyLeads, setMonthlyLeads] = useState<{ month: string; count: number }[]>([]);
  const [projectStatusData, setProjectStatusData] = useState<{ name: string; value: number }[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const today = todayIso();

      const [leadsRes, followupsRes, meetingsRes, quotationsRes, projectsRes, paymentsRes] =
        await Promise.all([
          supabase.from("leads").select("id, lead_code, business_name, website_status, status, city, created_at").eq("is_deleted", false).order("created_at", { ascending: false }).limit(200),
          supabase.from("followups").select("id, lead_id, followup_date, contact_method, status, purpose, lead:leads(business_name)").eq("status", "Pending").order("followup_date", { ascending: true }).limit(5),
          supabase.from("meetings").select("id, business_name, title, meeting_date, start_time, status").gte("meeting_date", today).order("meeting_date", { ascending: true }).limit(5),
          supabase.from("quotations").select("id, quotation_number, client_business_name, grand_total, status").order("created_at", { ascending: false }).limit(200),
          supabase.from("projects").select("id, project_code, name, status, expected_delivery_date, progress_percentage, budget").order("expected_delivery_date", { ascending: true }).limit(200),
          supabase.from("payments").select("amount_received, balance_amount"),
        ]);

      const leads = (leadsRes.data ?? []) as Lead[];
      const quotes = (quotationsRes.data ?? []) as Quotation[];
      const projects = (projectsRes.data ?? []) as Project[];
      const payments = (paymentsRes.data ?? []) as { amount_received: number; balance_amount: number }[];

      setStats({
        totalLeads: leads.length,
        newLeads: leads.filter((l) => l.status === "New").length,
        noWebsiteLeads: leads.filter((l) => l.website_status === "No Website").length,
        interestedLeads: leads.filter((l) => l.status === "Interested").length,
        followupsPending: (followupsRes.data ?? []).length,
        meetingsScheduled: (meetingsRes.data ?? []).length,
        quotationsSent: quotes.filter((q) => ["Sent to Client", "Viewed"].includes(q.status)).length,
        projectsRunning: projects.filter((p) => !["Completed", "Cancelled"].includes(p.status)).length,
        totalRevenue: payments.reduce((sum, p) => sum + Number(p.amount_received || 0), 0),
        pendingPayments: payments.reduce((sum, p) => sum + Number(p.balance_amount || 0), 0),
      });

      setRecentLeads(leads.slice(0, 5));
      setUpcomingFollowups((followupsRes.data ?? []) as unknown as Followup[]);
      setUpcomingMeetings((meetingsRes.data ?? []) as Meeting[]);
      setPendingQuotations(quotes.filter((q) => ["Draft", "Pending Approval", "Sent to Client"].includes(q.status)).slice(0, 4));
      setProjectDeadlines(projects.filter((p) => !["Completed", "Cancelled"].includes(p.status)).slice(0, 4));

      const byMonth = new Map<string, number>();
      for (const l of leads) {
        const label = new Date(l.created_at).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
        byMonth.set(label, (byMonth.get(label) || 0) + 1);
      }
      setMonthlyLeads(Array.from(byMonth.entries()).map(([month, count]) => ({ month, count })).reverse().slice(-6));

      const byStatus = new Map<string, number>();
      for (const p of projects) {
        byStatus.set(p.status, (byStatus.get(p.status) || 0) + 1);
      }
      setProjectStatusData(Array.from(byStatus.entries()).map(([name, value]) => ({ name, value })));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (isLoading) return <LoadingState label="Loading dashboard..." />;

  return (
    <>
      <PageHeader
        title={`Welcome back${profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}`}
        description="Clean overview of leads, follow-ups, quotations, projects, and revenue."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadDashboard} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Refresh
            </Button>
            {can("leads", "create") && (
              <Link href="/leads?new=1">
                <Button size="sm" leftIcon={<Plus className="h-4 w-4" />}>Add Lead</Button>
              </Link>
            )}
          </>
        }
      />

      {/* Responsive KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard highlight title="Total Leads" value={stats.totalLeads} subtitle={`${stats.newLeads} new leads`} icon={<Target className="h-5 w-5" />} />
        <KPICard title="No Website Leads" value={stats.noWebsiteLeads} subtitle="Primary agency targets" icon={<Globe className="h-5 w-5" />} />
        <KPICard title="Interested Leads" value={stats.interestedLeads} subtitle={`${stats.followupsPending} pending follow-ups`} icon={<PhoneCall className="h-5 w-5" />} />
        <KPICard title="Meetings" value={stats.meetingsScheduled} subtitle="Upcoming scheduled" icon={<Calendar className="h-5 w-5" />} />
        <KPICard title="Quotations Sent" value={stats.quotationsSent} subtitle="Awaiting response" icon={<FileText className="h-5 w-5" />} />
        <KPICard title="Active Projects" value={stats.projectsRunning} subtitle="In delivery pipeline" icon={<FolderKanban className="h-5 w-5" />} />
        <KPICard title="Monthly Revenue" value={formatCurrency(stats.totalRevenue)} subtitle="Collected payments" icon={<CreditCard className="h-5 w-5" />} />
        <KPICard title="Pending Payments" value={formatCurrency(stats.pendingPayments)} subtitle="Outstanding balance" icon={<CreditCard className="h-5 w-5" />} />
      </section>

      {/* Analytics */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="rounded-[28px] lg:col-span-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#29291F] dark:text-white">Lead Generation Trend</h2>
              <p className="text-xs text-[#777873]">Businesses captured by month</p>
            </div>
            <Link href="/leads" className="inline-flex items-center gap-1 rounded-[10px] bg-[#EDEDEA] px-3 py-1.5 text-xs font-semibold text-[#29291F] hover:bg-[#e1e1dd]">
              Leads <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {monthlyLeads.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#777873]">No leads recorded yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyLeads}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3E5E4" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#777873" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#777873" }} />
                  <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid #E3E5E4" }} />
                  <Bar dataKey="count" fill="#FA4548" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="rounded-[28px] lg:col-span-5">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#29291F] dark:text-white">Project Distribution</h2>
              <p className="text-xs text-[#777873]">By current status</p>
            </div>
            <Link href="/projects" className="inline-flex items-center gap-1 rounded-[10px] bg-[#EDEDEA] px-3 py-1.5 text-xs font-semibold text-[#29291F] hover:bg-[#e1e1dd]">
              Projects <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {projectStatusData.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#777873]">No projects created yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={projectStatusData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
                    {projectStatusData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid #E3E5E4" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </section>

      {/* Activity Lists */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#29291F] dark:text-white">Recent Leads</h2>
            <Link href="/leads" className="text-xs font-semibold text-[#FA4548] hover:underline">View all</Link>
          </div>
          {recentLeads.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#777873]">No leads yet.</p>
          ) : (
            <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
              {recentLeads.map((lead) => (
                <div key={lead.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{lead.business_name}</p>
                    <p className="text-xs text-[#777873]">{lead.lead_code}{lead.city ? ` · ${lead.city}` : ""}</p>
                  </div>
                  <StatusBadge status={lead.website_status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#29291F] dark:text-white">Upcoming Follow-ups & Meetings</h2>
            <Link href="/followups" className="text-xs font-semibold text-[#FA4548] hover:underline">Manage</Link>
          </div>
          {upcomingFollowups.length === 0 && upcomingMeetings.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#777873]">No upcoming follow-ups or meetings.</p>
          ) : (
            <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
              {upcomingFollowups.map((fu) => (
                <div key={fu.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{fu.lead?.business_name || "Lead Follow-up"}</p>
                    <p className="text-xs text-[#777873]">{formatDate(fu.followup_date)} · {fu.contact_method}</p>
                  </div>
                  <StatusBadge status={fu.status} />
                </div>
              ))}
              {upcomingMeetings.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{m.title}</p>
                    <p className="text-xs text-[#777873]">{m.business_name} · {formatDate(m.meeting_date)}</p>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#29291F] dark:text-white">Quotations & Active Deadlines</h2>
            <Link href="/quotations" className="text-xs font-semibold text-[#FA4548] hover:underline">Quotations</Link>
          </div>
          {pendingQuotations.length === 0 && projectDeadlines.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#777873]">No pending quotations or project deadlines.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {pendingQuotations.map((q) => (
                <div key={q.id} className="flex items-center justify-between rounded-[16px] bg-[#EDEDEA]/65 p-4 dark:bg-[#282c2a]">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{q.client_business_name}</p>
                    <p className="text-xs text-[#777873]">{q.quotation_number} · {formatCurrency(q.grand_total)}</p>
                  </div>
                  <StatusBadge status={q.status} />
                </div>
              ))}
              {projectDeadlines.map((p) => (
                <div key={p.id} className="rounded-[16px] border border-[#E3E5E4] bg-white p-4 dark:border-[#323734] dark:bg-[#161817]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <StatusBadge status={p.status} />
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EDEDEA]">
                    <div className="h-full rounded-full bg-[#FA4548]" style={{ width: `${p.progress_percentage}%` }} />
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium text-[#777873]">{p.progress_percentage}% · Due {formatDate(p.expected_delivery_date)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>
    </>
  );
}
