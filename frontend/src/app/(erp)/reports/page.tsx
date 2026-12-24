"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { exportToCsv, formatCurrency } from "@/lib/utils";
import { Button, Card, KPICard, LoadingState, PageHeader } from "@/components/ui";

export default function ReportsPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [report, setReport] = useState({
    totalLeads: 0,
    noWebsite: 0,
    converted: 0,
    totalQuotes: 0,
    acceptedQuotes: 0,
    activeProjects: 0,
    completedProjects: 0,
    revenue: 0,
    pendingBalance: 0,
  });

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [leadsRes, quotesRes, projRes, payRes] = await Promise.all([
        supabase.from("leads").select("website_status, status").eq("is_deleted", false),
        supabase.from("quotations").select("status, grand_total"),
        supabase.from("projects").select("status"),
        supabase.from("payments").select("amount_received, balance_amount"),
      ]);
      const leads = leadsRes.data ?? [];
      const quotes = quotesRes.data ?? [];
      const projects = projRes.data ?? [];
      const payments = payRes.data ?? [];

      setReport({
        totalLeads: leads.length,
        noWebsite: leads.filter((l) => l.website_status === "No Website").length,
        converted: leads.filter((l) => l.status === "Converted").length,
        totalQuotes: quotes.length,
        acceptedQuotes: quotes.filter((q) => q.status === "Accepted").length,
        activeProjects: projects.filter((p) => !["Completed", "Cancelled"].includes(p.status)).length,
        completedProjects: projects.filter((p) => p.status === "Completed").length,
        revenue: payments.reduce((s, p) => s + Number(p.amount_received || 0), 0),
        pendingBalance: payments.reduce((s, p) => s + Number(p.balance_amount || 0), 0),
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const conversionRate = report.totalLeads > 0 ? ((report.converted / report.totalLeads) * 100).toFixed(1) : "0.0";
  const quoteConversion = report.totalQuotes > 0 ? ((report.acceptedQuotes / report.totalQuotes) * 100).toFixed(1) : "0.0";

  const handleExport = () => {
    exportToCsv(
      "tk-erp-summary-report",
      ["Metric", "Value"],
      [
        ["Total Leads", report.totalLeads],
        ["Leads Without Website", report.noWebsite],
        ["Converted Leads", report.converted],
        ["Lead Conversion Rate (%)", conversionRate],
        ["Total Quotations", report.totalQuotes],
        ["Accepted Quotations", report.acceptedQuotes],
        ["Quotation Conversion Rate (%)", quoteConversion],
        ["Active Projects", report.activeProjects],
        ["Completed Projects", report.completedProjects],
        ["Total Revenue", report.revenue],
        ["Pending Balance", report.pendingBalance],
      ]
    );
  };

  if (isLoading) return <LoadingState label="Generating agency reports..." />;

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Live business, sales, project, and revenue metrics."
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => window.print()} leftIcon={<Printer className="h-4 w-4" />}>Print / PDF</Button>
            <Button size="sm" onClick={handleExport} leftIcon={<Download className="h-4 w-4" />}>Export CSV</Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Total Leads" value={report.totalLeads} subtitle={`${report.noWebsite} without website`} icon={<BarChart3 className="h-5 w-5" />} accent="blue" />
        <KPICard title="Lead Conversion" value={`${conversionRate}%`} subtitle={`${report.converted} converted`} icon={<BarChart3 className="h-5 w-5" />} accent="emerald" />
        <KPICard title="Quote Conversion" value={`${quoteConversion}%`} subtitle={`${report.acceptedQuotes} / ${report.totalQuotes} accepted`} icon={<BarChart3 className="h-5 w-5" />} accent="violet" />
        <KPICard title="Collected Revenue" value={formatCurrency(report.revenue)} subtitle={`Pending: ${formatCurrency(report.pendingBalance)}`} icon={<BarChart3 className="h-5 w-5" />} accent="cyan" />
      </div>
      <Card>
        <h2 className="mb-3 text-sm font-bold text-[#14213D] dark:text-white">Project Delivery Summary</h2>
        <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div className="rounded-xl bg-[#EDEDEA] p-4 dark:bg-[#282c2a]"><p className="text-xs text-[#777873]">Active Projects</p><p className="mt-1 text-xl font-extrabold">{report.activeProjects}</p></div>
          <div className="rounded-xl bg-[#EDEDEA] p-4 dark:bg-[#282c2a]"><p className="text-xs text-[#777873]">Completed</p><p className="mt-1 text-xl font-extrabold">{report.completedProjects}</p></div>
          <div className="rounded-xl bg-[#EDEDEA] p-4 dark:bg-[#282c2a]"><p className="text-xs text-[#777873]">Revenue Collected</p><p className="mt-1 text-xl font-extrabold text-[#399B72]">{formatCurrency(report.revenue)}</p></div>
          <div className="rounded-xl bg-[#EDEDEA] p-4 dark:bg-[#282c2a]"><p className="text-xs text-[#777873]">Outstanding</p><p className="mt-1 text-xl font-extrabold text-[#E45A5A]">{formatCurrency(report.pendingBalance)}</p></div>
        </div>
      </Card>
    </>
  );
}
