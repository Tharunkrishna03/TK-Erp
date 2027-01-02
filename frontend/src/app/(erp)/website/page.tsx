"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Globe, Save, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button, Card, Input, LoadingState, PageHeader, Textarea } from "@/components/ui";

type SectionKey = "announcement" | "hero" | "contact" | "about";

interface AnnouncementContent {
  enabled: boolean;
  text: string;
  link: string;
}

interface HeroContent {
  eyebrow: string;
  title: string;
  subtitle: string;
  cta_primary: string;
  cta_secondary: string;
}

interface ContactContent {
  phone1: string;
  phone2: string;
  email1: string;
  email2: string;
  address: string;
}

interface AboutContent {
  heading: string;
  description: string;
}

const DEFAULT_ANNOUNCEMENT: AnnouncementContent = { enabled: false, text: "", link: "/services" };
const DEFAULT_HERO: HeroContent = {
  eyebrow: "Training partner of MC-TECH Industrial School",
  title: "Career-Focused IT Training & Software Solutions",
  subtitle: "",
  cta_primary: "Explore Services",
  cta_secondary: "Contact Us",
};
const DEFAULT_CONTACT: ContactContent = {
  phone1: "+91 95971 51915",
  phone2: "+91 88707 84318",
  email1: "tkinfotechsoft@gmail.com",
  email2: "dtharunkrishna65@gmail.com",
  address: "",
};
const DEFAULT_ABOUT: AboutContent = { heading: "About TK-INFOTECHSOFT", description: "" };

export default function WebsiteCmsPage() {
  const { userId, hasRole } = useAuth();
  const { showToast } = useToast();
  const isAdmin = hasRole("super_admin") || hasRole("admin");

  const [tab, setTab] = useState<SectionKey>("announcement");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [announcement, setAnnouncement] = useState<AnnouncementContent>(DEFAULT_ANNOUNCEMENT);
  const [hero, setHero] = useState<HeroContent>(DEFAULT_HERO);
  const [contact, setContact] = useState<ContactContent>(DEFAULT_CONTACT);
  const [about, setAbout] = useState<AboutContent>(DEFAULT_ABOUT);

  const loadContent = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.from("website_content").select("section_key, content");
      if (error) throw error;
      for (const row of data ?? []) {
        const c = (row.content || {}) as Record<string, unknown>;
        if (row.section_key === "announcement") setAnnouncement({ ...DEFAULT_ANNOUNCEMENT, ...(c as Partial<AnnouncementContent>) });
        if (row.section_key === "hero") setHero({ ...DEFAULT_HERO, ...(c as Partial<HeroContent>) });
        if (row.section_key === "contact") setContact({ ...DEFAULT_CONTACT, ...(c as Partial<ContactContent>) });
        if (row.section_key === "about") setAbout({ ...DEFAULT_ABOUT, ...(c as Partial<AboutContent>) });
      }
    } catch (err) {
      showToast("Failed to load website content", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const saveSection = async (e: React.FormEvent, key: SectionKey, content: object) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast("Admin access required", "Only Admins can update website content.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("website_content")
        .upsert({ section_key: key, content, updated_by: userId, updated_at: new Date().toISOString() });
      if (error) throw error;
      showToast("Website updated!", `Live "${key}" section saved.`, "success");
    } catch (err) {
      showToast("Save failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Website CMS"
        actions={
          <Button size="sm" variant="outline" onClick={loadContent} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        }
      />

      <div className="flex gap-2 overflow-x-auto border-b border-[#E3E5E4] dark:border-[#323734]">
        {([
          { id: "announcement", label: "Announcement Banner" },
          { id: "hero", label: "Hero Section" },
          { id: "contact", label: "Contact & Address" },
          { id: "about", label: "About Section" },
        ] as { id: SectionKey; label: string }[]).map((t) => (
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

      {isLoading ? (
        <LoadingState label="Loading live website content..." />
      ) : (
        <Card className="max-w-3xl">
          <div className="mb-4 flex items-center gap-2 text-xs text-[#777873]">
            <Globe className="h-4 w-4 text-[#FA4548]" />
            <span>Changes saved here sync live to your corporate website via `/api/public/website-content/`.</span>
          </div>

          {tab === "announcement" && (
            <form onSubmit={(e) => saveSection(e, "announcement", announcement)} className="space-y-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-[#29291F] dark:text-white">
                <input
                  type="checkbox"
                  checked={announcement.enabled}
                  onChange={(e) => setAnnouncement({ ...announcement, enabled: e.target.checked })}
                />
                Show top announcement banner on website
              </label>
              <Input
                label="Banner Text"
                value={announcement.text}
                onChange={(e) => setAnnouncement({ ...announcement, text: e.target.value })}
                placeholder="e.g. Admissions open for 2027 Web & AI Internship batch!"
              />
              <Input
                label="Link Path or URL"
                value={announcement.link}
                onChange={(e) => setAnnouncement({ ...announcement, link: e.target.value })}
                placeholder="/services or https://..."
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>
                  Save Banner
                </Button>
              </div>
            </form>
          )}

          {tab === "hero" && (
            <form onSubmit={(e) => saveSection(e, "hero", hero)} className="space-y-4">
              <Input label="Eyebrow" value={hero.eyebrow} onChange={(e) => setHero({ ...hero, eyebrow: e.target.value })} />
              <Input label="Main Heading" value={hero.title} onChange={(e) => setHero({ ...hero, title: e.target.value })} />
              <Textarea label="Subtitle" rows={3} value={hero.subtitle} onChange={(e) => setHero({ ...hero, subtitle: e.target.value })} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Primary Button" value={hero.cta_primary} onChange={(e) => setHero({ ...hero, cta_primary: e.target.value })} />
                <Input label="Secondary Button" value={hero.cta_secondary} onChange={(e) => setHero({ ...hero, cta_secondary: e.target.value })} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>
                  Save Hero
                </Button>
              </div>
            </form>
          )}

          {tab === "contact" && (
            <form onSubmit={(e) => saveSection(e, "contact", contact)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Primary Phone" value={contact.phone1} onChange={(e) => setContact({ ...contact, phone1: e.target.value })} />
                <Input label="Secondary Phone" value={contact.phone2} onChange={(e) => setContact({ ...contact, phone2: e.target.value })} />
                <Input label="Primary Email" type="email" value={contact.email1} onChange={(e) => setContact({ ...contact, email1: e.target.value })} />
                <Input label="Secondary Email" type="email" value={contact.email2} onChange={(e) => setContact({ ...contact, email2: e.target.value })} />
              </div>
              <Textarea label="Office Address" rows={3} value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} />
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>
                  Save Contact Details
                </Button>
              </div>
            </form>
          )}

          {tab === "about" && (
            <form onSubmit={(e) => saveSection(e, "about", about)} className="space-y-4">
              <Input label="About Heading" value={about.heading} onChange={(e) => setAbout({ ...about, heading: e.target.value })} />
              <Textarea label="About Description" rows={5} value={about.description} onChange={(e) => setAbout({ ...about, description: e.target.value })} />
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-4 w-4" />}>
                  Save About
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </>
  );
}
