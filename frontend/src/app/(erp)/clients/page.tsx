"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import type { Client } from "@/lib/types";
import { Button, Card, EmptyState, Input, LoadingState, Modal, PageHeader, StatusBadge, Textarea } from "@/components/ui";
import { PaginationBar, SearchInput, usePaginatedList } from "@/components/ui/TableToolbar";

export default function ClientsPage() {
  const { userId, can } = useAuth();
  const { showToast } = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadClients = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.from("clients").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      setClients((data ?? []) as Client[]);
    } catch (err) {
      showToast("Failed to load clients", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("clients").insert({
        business_name: businessName.trim(),
        contact_person: contactPerson.trim() || null,
        mobile: mobile.trim() || null,
        email: email.trim() || null,
        city: city.trim() || null,
        gst_number: gstNumber.trim() || null,
        notes: notes.trim() || null,
        created_by: userId,
      });
      if (error) throw error;
      showToast("Client added", businessName, "success");
      setIsOpen(false);
      setBusinessName(""); setContactPerson(""); setMobile(""); setEmail(""); setCity(""); setGstNumber(""); setNotes("");
      await loadClients();
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const filtered = useMemo(
    () =>
      clients.filter(
        (c) =>
          !search.trim() ||
          `${c.business_name} ${c.client_code} ${c.contact_person ?? ""} ${c.city ?? ""} ${c.mobile ?? ""}`
            .toLowerCase()
            .includes(search.toLowerCase())
      ),
    [clients, search]
  );
  const pg = usePaginatedList(filtered, 10);

  return (
    <>
      <PageHeader
        title="Client Management"
        description="Approved customers converted from leads and quotations."
        actions={can("clients", "create") ? <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Add Client</Button> : undefined}
      />
      <SearchInput value={search} onChange={(v) => { setSearch(v); pg.setPage(1); }} placeholder="Search clients, code, contact, city..." />
      {isLoading ? (
        <LoadingState label="Loading clients..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Building2 className="h-6 w-6" />} title="No clients found" description="Convert an accepted quotation to automatically create a client." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E5E4] bg-[#EDEDEA]/65 text-[11px] font-bold uppercase text-[#777873] dark:border-[#323734] dark:bg-[#161817]">
                <tr>
                  <th className="p-3.5">Client</th>
                  <th className="p-3.5">Contact</th>
                  <th className="p-3.5">City</th>
                  <th className="p-3.5">GST</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                {pg.paginatedItems.map((c) => (
                  <tr key={c.id} className="hover:bg-[#EDEDEA]/60 dark:hover:bg-[#282c2a]/60">
                    <td className="p-3.5"><p className="font-semibold">{c.business_name}</p><p className="text-xs text-[#777873]">{c.client_code}</p></td>
                    <td className="p-3.5 text-xs"><p>{c.contact_person || "—"}</p><p className="text-[#A0A19D]">{c.mobile || c.email || ""}</p></td>
                    <td className="p-3.5 text-xs">{c.city || "—"}</td>
                    <td className="p-3.5 text-xs font-mono">{c.gst_number || "—"}</td>
                    <td className="p-3.5"><StatusBadge status={c.is_active ? "Active" : "Inactive"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pg.page} pageSize={pg.pageSize} totalItems={pg.totalItems} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} />
        </Card>
      )}
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Add Client">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Business Name" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
            <Input label="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            <Input label="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="GST Number (optional)" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
          </div>
          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Client</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
