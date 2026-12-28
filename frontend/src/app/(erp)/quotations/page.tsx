"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, FileText, Printer, Trash2, CheckCircle2, ArrowRightCircle, Share2, GitBranch, History } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { QUOTATION_STATUSES, SERVICE_CATEGORIES } from "@/lib/constants";
import { formatCurrency, formatDate, todayIso } from "@/lib/utils";
import type { CompanySettings, Lead, Quotation, QuotationItem } from "@/lib/types";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

const EMPTY_ITEM = (): QuotationItem => ({
  service_category: "Business Website",
  description: "Responsive Business Website Design & Development",
  quantity: 1,
  unit_price: 0,
  discount: 0,
  tax_rate: 18,
  line_total: 0,
});

export default function QuotationsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [search, setSearch] = useState("");
  const [leads, setLeads] = useState<Pick<Lead, "id" | "business_name" | "contact_person" | "email" | "mobile" | "location">[]>([]);

  const groupedQuotations = useMemo(() => {
    const groups = new Map<string, Quotation[]>();
    for (const item of quotations) {
      const rootId = item.parent_quotation_id || item.id;
      const list = groups.get(rootId) ?? [];
      list.push(item);
      groups.set(rootId, list);
    }
    const latestPerGroup: Quotation[] = [];
    for (const list of groups.values()) {
      list.sort((a, b) => b.version - a.version || b.created_at.localeCompare(a.created_at));
      latestPerGroup.push(list[0]);
    }
    return latestPerGroup.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [quotations]);

  const filteredQuotations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groupedQuotations;
    return groupedQuotations.filter((latest) => {
      const rootId = latest.parent_quotation_id || latest.id;
      return quotations.some(
        (item) =>
          (item.id === rootId || item.parent_quotation_id === rootId) &&
          ((item.quotation_number || "").toLowerCase().includes(q) ||
            (item.client_business_name || "").toLowerCase().includes(q) ||
            (item.contact_person || "").toLowerCase().includes(q) ||
            (item.status || "").toLowerCase().includes(q))
      );
    });
  }, [groupedQuotations, quotations, search]);

  const pg = usePaginatedList(filteredQuotations, 10);
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [revisingFrom, setRevisingFrom] = useState<Quotation | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Quotation | null>(null);
  const [previewQuote, setPreviewQuote] = useState<(Quotation & { items: QuotationItem[] }) | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [convertTarget, setConvertTarget] = useState<Quotation | null>(null);
  const [isConverting, setIsConverting] = useState(false);

  const [leadId, setLeadId] = useState("");
  const [clientBusinessName, setClientBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientMobile, setClientMobile] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [taxRate, setTaxRate] = useState(18);
  const [deliveryTimeline, setDeliveryTimeline] = useState("2-3 Weeks");
  const [paymentTerms, setPaymentTerms] = useState("50% Advance, 50% Before Handover");
  const [scopeOfWork, setScopeOfWork] = useState("");
  const [terms, setTerms] = useState("");
  const [items, setItems] = useState<QuotationItem[]>([EMPTY_ITEM()]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const [qRes, lRes, cRes] = await Promise.all([
        supabase.from("quotations").select("*").order("created_at", { ascending: false }),
        supabase.from("leads").select("id, business_name, contact_person, email, mobile, location").eq("is_deleted", false).order("business_name"),
        supabase.from("company_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (qRes.error) throw qRes.error;
      setQuotations((qRes.data ?? []) as Quotation[]);
      setLeads((lRes.data ?? []) as Pick<Lead, "id" | "business_name" | "contact_person" | "email" | "mobile" | "location">[]);
      if (cRes.data) {
        setCompany(cRes.data as CompanySettings);
        setTaxRate(Number(cRes.data.default_tax_rate ?? 18));
      }
    } catch (err) {
      showToast("Failed to load quotations", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Workflow handoff: /quotations?lead=<id> or /quotations?meeting=<id>
  useEffect(() => {
    if (typeof window === "undefined" || isLoading) return;
    const params = new URLSearchParams(window.location.search);
    const paramLead = params.get("lead");
    const paramMeeting = params.get("meeting");

    if (paramLead) {
      const l = leads.find((x) => x.id === paramLead);
      if (l) {
        setLeadId(l.id);
        setClientBusinessName(l.business_name);
        setContactPerson(l.contact_person || "");
        setClientEmail(l.email || "");
        setClientMobile(l.mobile || "");
        setClientAddress(l.location || "");
        setIsBuilderOpen(true);
        window.history.replaceState({}, "", "/quotations");
      }
      return;
    }

    if (paramMeeting) {
      const supabase = createClient();
      supabase
        .from("meetings")
        .select("id, lead_id, business_name, contact_person")
        .eq("id", paramMeeting)
        .maybeSingle()
        .then(({ data }) => {
          if (!data) return;
          if (data.lead_id) {
            setLeadId(data.lead_id);
            const l = leads.find((x) => x.id === data.lead_id);
            if (l) {
              setClientEmail(l.email || "");
              setClientMobile(l.mobile || "");
              setClientAddress(l.location || "");
            }
          }
          setClientBusinessName(data.business_name || "");
          setContactPerson(data.contact_person || "");
          setIsBuilderOpen(true);
          window.history.replaceState({}, "", "/quotations");
        });
    }
  }, [isLoading, leads]);

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, it) => s + Number(it.quantity) * Number(it.unit_price), 0);
    const discount = items.reduce((s, it) => s + Number(it.discount || 0), 0);
    const taxable = Math.max(0, subtotal - discount);
    const tax = (taxable * Number(taxRate || 0)) / 100;
    return { subtotal, discount, tax, grand: taxable + tax };
  }, [items, taxRate]);

  const getRootId = (q: Quotation): string => q.parent_quotation_id || q.id;

  const getRevisionChain = useCallback(
    (q: Quotation): Quotation[] => {
      const rootId = getRootId(q);
      return quotations
        .filter((x) => x.id === rootId || x.parent_quotation_id === rootId)
        .sort((a, b) => a.version - b.version);
    },
    [quotations]
  );

  const openNewBuilder = () => {
    setRevisingFrom(null);
    setLeadId("");
    setClientBusinessName("");
    setContactPerson("");
    setClientEmail("");
    setClientMobile("");
    setClientAddress("");
    setValidUntil("");
    setDeliveryTimeline("2-3 Weeks");
    setPaymentTerms("50% Advance, 50% Before Handover");
    setScopeOfWork("");
    setTerms("");
    setItems([EMPTY_ITEM()]);
    setIsBuilderOpen(true);
  };

  const openRevision = async (q: Quotation) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", q.id)
      .order("sort_order");
    if (error) {
      showToast("Failed to load items", error.message, "error");
      return;
    }
    setRevisingFrom(q);
    setLeadId(q.lead_id || "");
    setClientBusinessName(q.client_business_name || "");
    setContactPerson(q.contact_person || "");
    setClientEmail(q.client_email || "");
    setClientMobile(q.client_mobile || "");
    setClientAddress(q.client_address || "");
    setValidUntil(q.valid_until || "");
    setTaxRate(Number(q.tax_rate ?? company?.default_tax_rate ?? 18));
    setDeliveryTimeline(q.delivery_timeline || "2-3 Weeks");
    setPaymentTerms(q.payment_terms || "50% Advance, 50% Before Handover");
    setScopeOfWork(q.scope_of_work || "");
    setTerms(q.terms_and_conditions || "");
    const clonedItems = ((data ?? []) as QuotationItem[]).map((it) => ({
      service_category: it.service_category,
      description: it.description,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      discount: Number(it.discount || 0),
      tax_rate: Number(it.tax_rate ?? q.tax_rate ?? 18),
      line_total: Number(it.line_total || 0),
    }));
    setItems(clonedItems.length > 0 ? clonedItems : [EMPTY_ITEM()]);
    setIsBuilderOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientBusinessName.trim() || items.length === 0) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const rootId = revisingFrom ? getRootId(revisingFrom) : null;
      const nextVersion = revisingFrom
        ? Math.max(...getRevisionChain(revisingFrom).map((x) => x.version), revisingFrom.version) + 1
        : 1;

      const { data: q, error: qErr } = await supabase
        .from("quotations")
        .insert({
          lead_id: leadId || null,
          parent_quotation_id: rootId,
          version: nextVersion,
          quotation_date: todayIso(),
          valid_until: validUntil || null,
          client_business_name: clientBusinessName.trim(),
          contact_person: contactPerson.trim() || null,
          client_email: clientEmail.trim() || null,
          client_mobile: clientMobile.trim() || null,
          client_address: clientAddress.trim() || null,
          scope_of_work: scopeOfWork.trim() || null,
          delivery_timeline: deliveryTimeline.trim() || null,
          payment_terms: paymentTerms.trim() || null,
          terms_and_conditions: terms.trim() || company?.default_terms || null,
          subtotal: totals.subtotal,
          discount_total: totals.discount,
          tax_rate: taxRate,
          tax_total: totals.tax,
          grand_total: totals.grand,
          currency: company?.currency || "INR",
          status: "Draft",
          created_by: userId,
        })
        .select("*")
        .single();
      if (qErr) throw qErr;

      const itemRows = items.map((it, idx) => ({
        quotation_id: q.id,
        service_category: it.service_category,
        description: it.description,
        quantity: Number(it.quantity),
        unit_price: Number(it.unit_price),
        discount: Number(it.discount || 0),
        tax_rate: Number(taxRate || 0),
        line_total: Math.max(0, Number(it.quantity) * Number(it.unit_price) - Number(it.discount || 0)),
        sort_order: idx,
      }));
      const { error: iErr } = await supabase.from("quotation_items").insert(itemRows);
      if (iErr) throw iErr;

      showToast(
        revisingFrom ? `Revision v${nextVersion} created` : "Quotation created",
        `${q.quotation_number} saved.`,
        "success"
      );
      setIsBuilderOpen(false);
      setRevisingFrom(null);
      await loadData();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const openPreview = async (q: Quotation) => {
    const supabase = createClient();
    const { data } = await supabase.from("quotation_items").select("*").eq("quotation_id", q.id).order("sort_order");
    setPreviewQuote({ ...q, items: (data ?? []) as QuotationItem[] });
  };

  const handleStatusChange = async (q: Quotation, newStatus: string) => {
    const supabase = createClient();
    const { error } = await supabase.from("quotations").update({ status: newStatus }).eq("id", q.id);
    if (error) {
      showToast("Update failed", error.message, "error");
      return;
    }
    showToast("Status updated", `${q.quotation_number} → ${newStatus}`, "success");
    await loadData();
  };

  const handleConvertToProject = (q: Quotation) => {
    setConvertTarget(q);
  };

  const confirmConvertToProject = async () => {
    if (!convertTarget) return;
    setIsConverting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("convert_quotation_to_project", { p_quotation_id: convertTarget.id });
      if (error) throw error;
      showToast("Converted to Project!", "Client & Project with 11 milestones created.", "success");
      setConvertTarget(null);
      await loadData();
    } catch (err) {
      showToast("Conversion failed", err instanceof Error ? err.message : "Permission denied", "error");
    } finally {
      setIsConverting(false);
    }
  };

  const shareWhatsApp = (q: Quotation) => {
    const text = `Hello ${q.contact_person || q.client_business_name}, please find our website proposal ${q.quotation_number} from ${company?.company_name || "TK Web Development Services"} totaling ${formatCurrency(q.grand_total, q.currency)}.`;
    const phone = (q.client_mobile || "").replace(/\D/g, "");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <PageHeader
        title="Quotation Management"
        description="Build A4 printable website development proposals and convert accepted quotes into projects."
        actions={
          can("quotations", "create") ? (
            <Button size="sm" onClick={openNewBuilder} leftIcon={<Plus className="h-4 w-4" />}>
              New Quotation
            </Button>
          ) : undefined
        }
      />

      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search quotation #, client, status..." />
      {isLoading ? (
        <LoadingState label="Loading quotations..." />
      ) : filteredQuotations.length === 0 ? (
        <EmptyState icon={<FileText className="h-6 w-6" />} title="No quotations found" description="Create your first professional website proposal." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase tracking-wider text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Quotation #</th>
                  <th className="p-3.5">Client</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Grand Total</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((q) => {
                  const revCount = getRevisionChain(q).length;
                  return (
                  <tr key={q.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5 font-mono text-xs font-semibold text-[#FA4548]">
                      <span>{q.quotation_number}</span>{" "}
                      <span className="text-[#A0A19D]">v{q.version}</span>
                      {revCount > 1 && (
                        <button
                          type="button"
                          onClick={() => setHistoryTarget(q)}
                          className="ml-1.5 rounded-[8px] bg-[#EDEDEA] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#29291F] hover:bg-[#FA4548]/15 hover:text-[#FA4548] dark:bg-[#282c2a] dark:text-[#f1f3f2]"
                        >
                          {revCount} revs
                        </button>
                      )}
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-[#29291F] dark:text-white">{q.client_business_name}</p>
                      <p className="text-xs text-[#777873]">{q.contact_person || q.client_mobile || "—"}</p>
                    </td>
                    <td className="p-3.5 text-xs text-[#777873]">{formatDate(q.quotation_date)}</td>
                    <td className="p-3.5 font-bold text-[#29291F] dark:text-white">{formatCurrency(q.grand_total, q.currency)}</td>
                    <td className="p-3.5">
                      {can("quotations", "edit") && q.status !== "Accepted" ? (
                        <select
                          value={q.status}
                          onChange={(e) => handleStatusChange(q, e.target.value)}
                          className="rounded-lg border border-[#E3E5E4] bg-white px-2 py-1 text-xs font-medium dark:border-[#323734] dark:bg-[#161817]"
                        >
                          {QUOTATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <StatusBadge status={q.status} />
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="xs" variant="outline" onClick={() => openPreview(q)} leftIcon={<Printer className="h-3.5 w-3.5" />}>A4 Preview</Button>
                        {can("quotations", "create") && (
                          <Button size="xs" variant="outline" onClick={() => openRevision(q)} title="Create revised version" leftIcon={<GitBranch className="h-3.5 w-3.5" />}>Revise</Button>
                        )}
                        {getRevisionChain(q).length > 1 && (
                          <Button size="xs" variant="ghost" onClick={() => setHistoryTarget(q)} title="View revision history"><History className="h-3.5 w-3.5" /></Button>
                        )}
                        <Button size="xs" variant="ghost" onClick={() => shareWhatsApp(q)} title="Share via WhatsApp"><Share2 className="h-3.5 w-3.5" /></Button>
                        {q.status !== "Accepted" && (can("quotations", "approve") || can("projects", "create")) && (
                          <Button size="xs" variant="primary" onClick={() => handleConvertToProject(q)} leftIcon={<ArrowRightCircle className="h-3.5 w-3.5" />}>Convert to Project</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}

      {/* Quotation Builder Modal */}
      <Modal
        isOpen={isBuilderOpen}
        onClose={() => {
          setIsBuilderOpen(false);
          setRevisingFrom(null);
        }}
        title={
          revisingFrom
            ? `Revise Quotation (${revisingFrom.quotation_number} v${revisingFrom.version})`
            : "Create Website Quotation"
        }
        size="2xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {revisingFrom && (
            <div className="flex items-center justify-between rounded-[14px] border border-[#E9A23B]/40 bg-[#E9A23B]/10 px-3.5 py-2.5 text-xs text-[#29291F] dark:text-[#f1f3f2]">
              <span className="font-semibold">
                Creating revision{" "}
                <strong>
                  v{Math.max(...getRevisionChain(revisingFrom).map((x) => x.version), revisingFrom.version) + 1}
                </strong>{" "}
                from {revisingFrom.quotation_number} (v{revisingFrom.version})
              </span>
              <span className="text-[#777873]">Original version stays intact</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Link Lead (optional)"
              placeholder="Select lead"
              value={leadId}
              onChange={(e) => {
                setLeadId(e.target.value);
                const l = leads.find((x) => x.id === e.target.value);
                if (l) {
                  setClientBusinessName(l.business_name);
                  setContactPerson(l.contact_person || "");
                  setClientEmail(l.email || "");
                  setClientMobile(l.mobile || "");
                  setClientAddress(l.location || "");
                }
              }}
              options={leads.map((l) => ({ label: l.business_name, value: l.id }))}
            />
            <Input label="Client Business Name" required value={clientBusinessName} onChange={(e) => setClientBusinessName(e.target.value)} />
            <Input label="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            <Input label="Email" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
            <Input label="Mobile" value={clientMobile} onChange={(e) => setClientMobile(e.target.value)} />
            <Input label="Valid Until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            <Input label="Delivery Timeline" value={deliveryTimeline} onChange={(e) => setDeliveryTimeline(e.target.value)} />
            <Input label="Tax Rate (%)" type="number" min={0} max={50} step={0.01} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} />
            <Input label="Client Address" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#777873]">Service Items</h3>
              <Button size="xs" variant="outline" onClick={() => setItems([...items, EMPTY_ITEM()])} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add Item</Button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E3E5E4] p-3 sm:grid-cols-12 dark:border-[#323734]">
                <div className="sm:col-span-3">
                  <select value={it.service_category} onChange={(e) => { const n = [...items]; n[idx].service_category = e.target.value; setItems(n); }} className="w-full rounded-lg border border-[#E3E5E4] px-2 py-2 text-xs">
                    {SERVICE_CATEGORIES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <input value={it.description} onChange={(e) => { const n = [...items]; n[idx].description = e.target.value; setItems(n); }} placeholder="Description" className="w-full rounded-lg border border-[#E3E5E4] px-2.5 py-2 text-xs" />
                </div>
                <div className="sm:col-span-1">
                  <input type="number" min={1} value={it.quantity} onChange={(e) => { const n = [...items]; n[idx].quantity = Number(e.target.value); setItems(n); }} placeholder="Qty" className="w-full rounded-lg border border-[#E3E5E4] px-2 py-2 text-xs" />
                </div>
                <div className="sm:col-span-2">
                  <input type="number" min={0} value={it.unit_price} onChange={(e) => { const n = [...items]; n[idx].unit_price = Number(e.target.value); setItems(n); }} placeholder="Price" className="w-full rounded-lg border border-[#E3E5E4] px-2 py-2 text-xs" />
                </div>
                <div className="sm:col-span-1">
                  <input type="number" min={0} value={it.discount} onChange={(e) => { const n = [...items]; n[idx].discount = Number(e.target.value); setItems(n); }} placeholder="Disc" className="w-full rounded-lg border border-[#E3E5E4] px-2 py-2 text-xs" />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {items.length > 1 && (
                    <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-[#E45A5A] hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Textarea label="Scope of Work" rows={2} value={scopeOfWork} onChange={(e) => setScopeOfWork(e.target.value)} />
            <Textarea label="Payment Terms" rows={2} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
          </div>
          <Textarea label="Terms & Conditions" rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} />

          <div className="flex flex-col items-end gap-1 rounded-xl bg-[#EDEDEA] p-4 text-sm dark:bg-[#282c2a]">
            <p className="text-xs text-[#777873]">Subtotal: {formatCurrency(totals.subtotal)} | Discount: {formatCurrency(totals.discount)} | Tax ({taxRate}%): {formatCurrency(totals.tax)}</p>
            <p className="text-lg font-extrabold text-[#14213D] dark:text-white">Grand Total: {formatCurrency(totals.grand)}</p>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsBuilderOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving} leftIcon={<CheckCircle2 className="h-4 w-4" />}>Save Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* A4 Printable Preview */}
      {previewQuote && (
        <div className="print-modal-wrapper fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 p-4">
          <div className="no-print mx-auto mb-3 flex max-w-[210mm] justify-end gap-2">
            <Button size="sm" onClick={() => window.print()} leftIcon={<Printer className="h-4 w-4" />}>Print / Save A4 PDF</Button>
            <Button size="sm" variant="outline" onClick={() => setPreviewQuote(null)}>Close</Button>
          </div>
          <div className="print-only-area mx-auto min-h-[297mm] max-w-[210mm] rounded-xl bg-white p-10 text-[#29291F] shadow-2xl">
            <div className="flex items-start justify-between border-b-2 border-[#FA4548] pb-6">
              <div className="flex items-start gap-4">
                <img
                  src="/logo.png"
                  alt={company?.company_name || "TK Infotechsoft"}
                  className="h-16 w-16 shrink-0 object-contain"
                />
                <div>
                  <h2 className="text-2xl font-black text-[#29291F]">{company?.company_name || "TK Infotechsoft"}</h2>
                  {company?.address && <p className="text-xs text-[#777873]">{company.address}</p>}
                  <p className="text-xs text-[#777873]">{[company?.phone, company?.email, company?.website].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-extrabold uppercase tracking-wider text-[#29291F]">Quotation</p>
                <p className="font-mono text-sm font-bold text-[#FA4548]">{previewQuote.quotation_number} (v{previewQuote.version})</p>
                <p className="text-xs text-[#777873]">Date: {formatDate(previewQuote.quotation_date)}</p>
                {previewQuote.valid_until && <p className="text-xs text-[#777873]">Valid Until: {formatDate(previewQuote.valid_until)}</p>}
              </div>
            </div>
            <div className="my-6 rounded-lg bg-[#EDEDEA] p-4 text-sm">
              <p className="text-[11px] font-bold uppercase text-[#A0A19D]">Prepared For</p>
              <p className="font-bold text-[#29291F]">{previewQuote.client_business_name}</p>
              {previewQuote.contact_person && <p className="text-xs">{previewQuote.contact_person}</p>}
              <p className="text-xs text-[#777873]">{[previewQuote.client_mobile, previewQuote.client_email, previewQuote.client_address].filter(Boolean).join(" · ")}</p>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100 uppercase text-[#777873]">
                  <th className="p-2.5">Service</th>
                  <th className="p-2.5">Description</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Rate</th>
                  <th className="p-2.5 text-right">Discount</th>
                  <th className="p-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {previewQuote.items.map((it, i) => (
                  <tr key={i}>
                    <td className="p-2.5 font-semibold">{it.service_category}</td>
                    <td className="p-2.5">{it.description}</td>
                    <td className="p-2.5 text-right">{it.quantity}</td>
                    <td className="p-2.5 text-right">{formatCurrency(it.unit_price, previewQuote.currency)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(it.discount, previewQuote.currency)}</td>
                    <td className="p-2.5 text-right font-semibold">{formatCurrency(it.line_total, previewQuote.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-6 flex justify-end">
              <div className="w-64 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(previewQuote.subtotal, previewQuote.currency)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(previewQuote.discount_total, previewQuote.currency)}</span></div>
                <div className="flex justify-between"><span>Tax ({previewQuote.tax_rate}%)</span><span>{formatCurrency(previewQuote.tax_total, previewQuote.currency)}</span></div>
                <div className="flex justify-between border-t-2 border-slate-800 pt-2 text-base font-extrabold"><span>Grand Total</span><span>{formatCurrency(previewQuote.grand_total, previewQuote.currency)}</span></div>
              </div>
            </div>
            {(previewQuote.scope_of_work || previewQuote.payment_terms || previewQuote.delivery_timeline || previewQuote.terms_and_conditions) && (
              <div className="mt-8 space-y-3 border-t border-[#E3E5E4] pt-6 text-xs text-[#29291F]">
                {previewQuote.delivery_timeline && <p><strong>Delivery Timeline:</strong> {previewQuote.delivery_timeline}</p>}
                {previewQuote.payment_terms && <p><strong>Payment Terms:</strong> {previewQuote.payment_terms}</p>}
                {previewQuote.scope_of_work && <div><strong>Scope of Work:</strong><p className="mt-1 whitespace-pre-line">{previewQuote.scope_of_work}</p></div>}
                {previewQuote.terms_and_conditions && <div><strong>Terms & Conditions:</strong><p className="mt-1 whitespace-pre-line">{previewQuote.terms_and_conditions}</p></div>}
              </div>
            )}
          </div>
        </div>
      )}
      <Modal
        isOpen={historyTarget !== null}
        onClose={() => setHistoryTarget(null)}
        title={
          historyTarget
            ? `Revision History — ${historyTarget.client_business_name}`
            : "Revision History"
        }
        size="lg"
      >
        {historyTarget && (
          <div className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
            {getRevisionChain(historyTarget).map((rev) => (
              <div key={rev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#FA4548]">
                      {rev.quotation_number}
                    </span>
                    <span className="rounded-[8px] bg-[#EDEDEA] px-2 py-0.5 text-[11px] font-bold text-[#29291F] dark:bg-[#282c2a] dark:text-white">
                      v{rev.version}
                    </span>
                    <StatusBadge status={rev.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#777873]">
                    {formatDate(rev.quotation_date)} · {formatCurrency(rev.grand_total, rev.currency)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setHistoryTarget(null);
                      openPreview(rev);
                    }}
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                  >
                    Preview
                  </Button>
                  {can("quotations", "create") && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setHistoryTarget(null);
                        openRevision(rev);
                      }}
                      leftIcon={<GitBranch className="h-3.5 w-3.5" />}
                    >
                      Revise
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={convertTarget !== null}
        onClose={() => setConvertTarget(null)}
        onConfirm={confirmConvertToProject}
        title="Convert Quotation to Project"
        description={
          convertTarget
            ? `Convert quotation ${convertTarget.quotation_number} into a Client and Project with all 11 standard web development milestones?`
            : ""
        }
        confirmLabel="Convert to Project"
        variant="primary"
        isLoading={isConverting}
      />
    </>
  );
}
