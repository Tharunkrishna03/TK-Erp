"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Plus, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { PAYMENT_METHODS, PAYMENT_STAGES } from "@/lib/constants";
import { formatCurrency, formatDate, todayIso } from "@/lib/utils";
import type { Payment, Project } from "@/lib/types";
import { Button, Card, EmptyState, Input, KPICard, LoadingState, Modal, PageHeader, Select, StatusBadge, Textarea } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function PaymentsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        (p.invoice_number || "").toLowerCase().includes(q) ||
        (p.client?.business_name || "").toLowerCase().includes(q) ||
        (p.project?.name || "").toLowerCase().includes(q) ||
        (p.payment_stage || "").toLowerCase().includes(q) ||
        (p.status || "").toLowerCase().includes(q)
    );
  }, [payments, search]);

  const pg = usePaginatedList(filteredPayments, 10);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);

  const [projectId, setProjectId] = useState("");
  const [stage, setStage] = useState("Advance Payment");
  const [amountReceived, setAmountReceived] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [method, setMethod] = useState("UPI");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [payRes, projRes] = await Promise.all([
        supabase.from("payments").select("*, project:projects(id, name, project_code, budget), client:clients(id, business_name, client_code, mobile, email)").order("payment_date", { ascending: false }),
        supabase.from("projects").select("id, name, client_id, budget").order("name"),
      ]);
      if (payRes.error) throw payRes.error;
      setPayments((payRes.data ?? []) as unknown as Payment[]);
      setProjects((projRes.data ?? []) as unknown as Project[]);
    } catch (err) {
      showToast("Failed to load payments", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = useMemo(() => ({
    collected: payments.reduce((s, p) => s + Number(p.amount_received || 0), 0),
    pending: payments.reduce((s, p) => s + Number(p.balance_amount || 0), 0),
    count: payments.length,
  }), [payments]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    const received = Number(amountReceived || 0);
    const total = Number(project.budget || 0);
    const balance = Math.max(0, total - received);
    const status = received <= 0 ? "Pending" : balance === 0 ? "Paid" : "Partially Paid";

    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("payments").insert({
        project_id: project.id,
        client_id: project.client_id,
        payment_stage: stage,
        total_project_amount: total,
        amount_received: received,
        balance_amount: balance,
        payment_date: paymentDate,
        payment_method: method,
        transaction_reference: reference.trim() || null,
        notes: notes.trim() || null,
        status,
        recorded_by: userId,
      });
      if (error) throw error;
      showToast("Payment recorded", formatCurrency(received), "success");
      setIsOpen(false);
      setAmountReceived(""); setReference(""); setNotes("");
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Payment Management"
        description="Record advance, milestone, and final payments with printable receipts."
        actions={can("payments", "create") ? <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Record Payment</Button> : undefined}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KPICard title="Total Collected" value={formatCurrency(summary.collected)} icon={<CreditCard className="h-5 w-5" />} accent="emerald" />
        <KPICard title="Outstanding Balance" value={formatCurrency(summary.pending)} icon={<CreditCard className="h-5 w-5" />} accent="rose" />
        <KPICard title="Payment Entries" value={summary.count} icon={<CreditCard className="h-5 w-5" />} accent="blue" />
      </div>

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search invoice, client, project..." />
      {isLoading ? (
        <LoadingState label="Loading payments..." />
      ) : filteredPayments.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-6 w-6" />} title="No payments found" description="Record your first client advance or milestone payment." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Invoice #</th>
                  <th className="p-3.5">Client / Project</th>
                  <th className="p-3.5">Stage</th>
                  <th className="p-3.5">Received</th>
                  <th className="p-3.5">Balance</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((p) => (
                  <tr key={p.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5 font-mono text-xs font-semibold text-[#FA4548]">{p.invoice_number}</td>
                    <td className="p-3.5"><p className="font-semibold">{p.client?.business_name}</p><p className="text-xs text-[#777873]">{p.project?.name}</p></td>
                    <td className="p-3.5 text-xs">{p.payment_stage}</td>
                    <td className="p-3.5 text-xs font-bold text-[#399B72]">{formatCurrency(p.amount_received)}</td>
                    <td className="p-3.5 text-xs font-semibold text-[#E45A5A]">{formatCurrency(p.balance_amount)}</td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(p.payment_date)}</td>
                    <td className="p-3.5"><StatusBadge status={p.status} /></td>
                    <td className="p-3.5 text-right"><Button size="xs" variant="outline" onClick={() => setReceipt(p)} leftIcon={<Printer className="h-3.5 w-3.5" />}>Receipt</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Record Payment">
        <form onSubmit={handleSave} className="space-y-4">
          <Select label="Project" required placeholder="Select project" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projects.map((p) => ({ label: `${p.name} (${formatCurrency(p.budget)})`, value: p.id }))} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Payment Stage" value={stage} onChange={(e) => setStage(e.target.value)} options={PAYMENT_STAGES.map((s) => ({ label: s, value: s }))} />
            <Input label="Amount Received (INR)" type="number" min={0} step="0.01" required value={amountReceived} onChange={(e) => setAmountReceived(e.target.value)} />
            <Input label="Payment Date" type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            <Select label="Method" value={method} onChange={(e) => setMethod(e.target.value)} options={PAYMENT_METHODS.map((m) => ({ label: m, value: m }))} />
          </div>
          <Input label="Transaction Reference / UTR" value={reference} onChange={(e) => setReference(e.target.value)} />
          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Payment</Button>
          </div>
        </form>
      </Modal>

      {receipt && (
        <div className="print-modal-wrapper fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 p-4">
          <div className="no-print mx-auto mb-3 flex max-w-lg justify-end gap-2">
            <Button size="sm" onClick={() => window.print()} leftIcon={<Printer className="h-4 w-4" />}>Print Receipt</Button>
            <Button size="sm" variant="outline" onClick={() => setReceipt(null)}>Close</Button>
          </div>
          <div className="print-only-area mx-auto max-w-lg rounded-xl bg-white p-8 text-[#29291F] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#FA4548] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.png"
                  alt="TK Infotechsoft"
                  className="h-12 w-12 shrink-0 object-contain"
                />
                <div>
                  <h2 className="text-lg font-black text-[#29291F]">TK Infotechsoft</h2>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#777873]">Payment Receipt / Bill</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-bold text-[#FA4548]">{receipt.invoice_number}</p>
                <p className="text-xs text-[#777873]">{formatDate(receipt.payment_date)}</p>
              </div>
            </div>
            <div className="my-5 space-y-2 border-b border-[#E3E5E4] pb-4 text-sm">
              <div className="flex justify-between"><span className="text-[#777873]">Client</span><strong>{receipt.client?.business_name}</strong></div>
              <div className="flex justify-between"><span className="text-[#777873]">Project</span><strong>{receipt.project?.name}</strong></div>
              <div className="flex justify-between"><span className="text-[#777873]">Stage</span><span>{receipt.payment_stage}</span></div>
              <div className="flex justify-between"><span className="text-[#777873]">Method</span><span>{receipt.payment_method}</span></div>
              {receipt.transaction_reference && <div className="flex justify-between"><span className="text-[#777873]">Ref</span><span className="font-mono text-xs">{receipt.transaction_reference}</span></div>}
              <div className="flex justify-between border-t border-[#E3E5E4] pt-2 text-base"><span className="font-semibold">Amount Received</span><strong className="text-[#399B72]">{formatCurrency(receipt.amount_received)}</strong></div>
              <div className="flex justify-between text-xs"><span className="text-[#777873]">Remaining Balance</span><span>{formatCurrency(receipt.balance_amount)}</span></div>
            </div>
            <p className="text-center text-xs text-[#A0A19D]">Thank you for your business — TK Infotechsoft</p>
          </div>
        </div>
      )}
    </>
  );
}
