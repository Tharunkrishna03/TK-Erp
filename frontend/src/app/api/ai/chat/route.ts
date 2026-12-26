import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const BACKEND_URL = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");

function fmtInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: val % 1 === 0 ? 0 : 2,
  }).format(val || 0);
}

function detectIntent(message: string, lastIntent?: string | null): string {
  const t = message.toLowerCase().trim();
  if (/summary|overview|compare|performance|analytics|report/.test(t)) return "summary";
  if (/holiday|present|absent|attendance|leave|employee/.test(t)) return "hr";
  if (/payment|revenue|paid|outstanding|balance|invoice/.test(t)) return "payments";
  if (/quotation|quote|proposal/.test(t)) return "quotations";
  if (/meeting|session|appointment/.test(t)) return "meetings";
  if (/follow-up|followup|follow up|overdue|immediate/.test(t)) return "followups";
  if (/project|task|milestone|developer|deadline|delayed/.test(t)) return "projects";
  if (/lead|business|website|interested|not contacted|prospect|client/.test(t)) return "leads";
  if (lastIntent && /them|those|their|list|show|names|which|details/.test(t)) return lastIntent;
  return "summary";
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user || !session?.access_token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const message = String(body?.message || "").trim();
    if (!message) return NextResponse.json({ error: "Message is required." }, { status: 400 });
    if (message.length > 1000) return NextResponse.json({ error: "Message too long." }, { status: 400 });

    // 1. Try Django backend first if configured and non-empty
    if (BACKEND_URL && !BACKEND_URL.includes("127.0.0.1") && !BACKEND_URL.includes("localhost")) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/ai/chat/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ message }),
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          return NextResponse.json(await res.json());
        }
      } catch {
        // Fall through cleanly to direct RLS-enforced Supabase query
      }
    }

    // 2. Direct RLS-enforced Supabase query using the caller's own session token
    const { data: lastMsg } = await supabase
      .from("ai_chat_messages")
      .select("metadata")
      .eq("user_id", user.id)
      .eq("role", "assistant")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastIntent = (lastMsg?.metadata as { intent?: string } | null)?.intent ?? null;
    const intent = detectIntent(message, lastIntent);

    await supabase.from("ai_chat_messages").insert({
      user_id: user.id,
      role: "user",
      content: message,
      metadata: {},
    });

    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const t = message.toLowerCase();

    let answer = "";
    let table: { headers: string[]; rows: string[][] } | null = null;
    let links: { label: string; href: string }[] = [];

    if (intent === "leads") {
      const { data: leads = [] } = await supabase
        .from("leads")
        .select("lead_code, business_name, website_status, status, city, mobile, created_at")
        .eq("is_deleted", false)
        .order("created_at", { ascending: false })
        .limit(200);
      const list = leads ?? [];
      const noWeb = list.filter((l) => l.website_status === "No Website");
      const interested = list.filter((l) => l.status === "Interested");
      const notContacted = list.filter((l) => ["New", "Not Contacted"].includes(l.status));

      if (t.includes("without website") || t.includes("no website")) {
        answer = `You have **${noWeb.length}** business(es) without a website out of **${list.length}** total authorized leads.`;
        table = noWeb.length
          ? {
              headers: ["Code", "Business Name", "City", "Status", "Mobile"],
              rows: noWeb.slice(0, 15).map((l) => [l.lead_code, l.business_name, l.city || "—", l.status, l.mobile || "—"]),
            }
          : null;
      } else if (t.includes("interested")) {
        answer = `**${interested.length}** of your **${list.length}** leads currently have **Interested** status.`;
        table = interested.length
          ? {
              headers: ["Code", "Business Name", "City", "Website", "Mobile"],
              rows: interested.slice(0, 15).map((l) => [l.lead_code, l.business_name, l.city || "—", l.website_status, l.mobile || "—"]),
            }
          : null;
      } else if (t.includes("not contacted")) {
        answer = `**${notContacted.length}** lead(s) have not been contacted yet.`;
        table = notContacted.length
          ? {
              headers: ["Code", "Business Name", "City", "Status", "Mobile"],
              rows: notContacted.slice(0, 15).map((l) => [l.lead_code, l.business_name, l.city || "—", l.status, l.mobile || "—"]),
            }
          : null;
      } else {
        const thisMonth = list.filter((l) => (l.created_at || "").slice(0, 10) >= monthStart).length;
        answer = `You currently have **${list.length}** authorized lead(s): **${noWeb.length}** without a website, **${interested.length}** interested, **${notContacted.length}** not contacted, and **${thisMonth}** added this month.`;
        table = list.length
          ? {
              headers: ["Code", "Business Name", "Website", "Status", "City"],
              rows: list.slice(0, 15).map((l) => [l.lead_code, l.business_name, l.website_status, l.status, l.city || "—"]),
            }
          : null;
      }
      links = [{ label: "Open Leads", href: "/leads" }];
    } else if (intent === "followups") {
      const { data: fus = [] } = await supabase
        .from("followups")
        .select("followup_date, contact_method, status, purpose, lead:leads(business_name)")
        .order("followup_date", { ascending: true })
        .limit(100);
      const list = fus ?? [];
      const overdue = list.filter((f) => f.status === "Pending" && f.followup_date < today);
      const dueToday = list.filter((f) => f.status === "Pending" && f.followup_date === today);
      const rows = t.includes("overdue") ? overdue : t.includes("today") ? dueToday : [...overdue, ...dueToday];
      answer = `Follow-ups: **${dueToday.length}** due today and **${overdue.length}** overdue.`;
      table = rows.length
        ? {
            headers: ["Business", "Date", "Method", "Status", "Purpose"],
            rows: rows.slice(0, 15).map((f) => {
              const ld = Array.isArray(f.lead) ? f.lead[0] : f.lead;
              return [ld?.business_name || "Lead", f.followup_date, f.contact_method, f.status, f.purpose || "—"];
            }),
          }
        : null;
      links = [{ label: "Open Follow-ups", href: "/followups" }];
    } else if (intent === "meetings") {
      const { data: ms = [] } = await supabase
        .from("meetings")
        .select("business_name, title, meeting_date, start_time, status")
        .gte("meeting_date", today)
        .order("meeting_date", { ascending: true })
        .limit(20);
      const list = ms ?? [];
      const todayCnt = list.filter((m) => m.meeting_date === today).length;
      answer = `You have **${todayCnt}** meeting(s) today and **${list.length}** upcoming meeting(s).`;
      table = list.length
        ? {
            headers: ["Business", "Title", "Date", "Time", "Status"],
            rows: list.slice(0, 15).map((m) => [m.business_name, m.title, m.meeting_date, String(m.start_time).slice(0, 5), m.status]),
          }
        : null;
      links = [{ label: "Open Meetings", href: "/meetings" }];
    } else if (intent === "quotations") {
      const { data: qs = [] } = await supabase
        .from("quotations")
        .select("quotation_number, client_business_name, grand_total, status, quotation_date")
        .order("created_at", { ascending: false })
        .limit(100);
      const list = qs ?? [];
      const accepted = list.filter((q) => q.status === "Accepted").length;
      const pending = list.filter((q) => ["Draft", "Pending Approval"].includes(q.status));
      const conv = list.length ? ((accepted / list.length) * 100).toFixed(1) : "0.0";
      answer = `Quotations: **${list.length}** total, **${pending.length}** pending approval/draft, **${accepted}** accepted (**${conv}%** conversion).`;
      table = list.length
        ? {
            headers: ["Number", "Client", "Total", "Status", "Date"],
            rows: (t.includes("pending") ? pending : list).slice(0, 15).map((q) => [q.quotation_number, q.client_business_name, fmtInr(Number(q.grand_total)), q.status, q.quotation_date]),
          }
        : null;
      links = [{ label: "Open Quotations", href: "/quotations" }];
    } else if (intent === "projects") {
      const { data: ps = [] } = await supabase
        .from("projects")
        .select("project_code, name, status, progress_percentage, expected_delivery_date")
        .order("expected_delivery_date", { ascending: true })
        .limit(100);
      const { data: ts = [] } = await supabase.from("project_tasks").select("title, status, due_date").limit(100);
      const active = (ps ?? []).filter((p) => !["Completed", "Cancelled"].includes(p.status));
      const pendingTasks = (ts ?? []).filter((x) => x.status !== "Completed");
      answer = `Projects: **${active.length}** active project(s) and **${pendingTasks.length}** pending task(s).`;
      table = active.length
        ? {
            headers: ["Code", "Project", "Progress", "Status", "Deadline"],
            rows: active.slice(0, 15).map((p) => [p.project_code, p.name, `${p.progress_percentage}%`, p.status, p.expected_delivery_date || "—"]),
          }
        : null;
      links = [{ label: "Open Projects", href: "/projects" }, { label: "Open Tasks", href: "/tasks" }];
    } else if (intent === "payments") {
      const { data: pay = [] } = await supabase
        .from("payments")
        .select("invoice_number, amount_received, balance_amount, payment_date, status")
        .order("payment_date", { ascending: false })
        .limit(100);
      const list = pay ?? [];
      const rev = list.reduce((s, p) => s + Number(p.amount_received || 0), 0);
      const bal = list.reduce((s, p) => s + Number(p.balance_amount || 0), 0);
      const monthRev = list.filter((p) => p.payment_date >= monthStart).reduce((s, p) => s + Number(p.amount_received || 0), 0);
      answer = `Total revenue collected: **${fmtInr(rev)}** (**${fmtInr(monthRev)}** this month). Outstanding balance: **${fmtInr(bal)}**.`;
      table = list.length
        ? {
            headers: ["Invoice", "Received", "Balance", "Date", "Status"],
            rows: list.slice(0, 15).map((p) => [p.invoice_number, fmtInr(Number(p.amount_received)), fmtInr(Number(p.balance_amount)), p.payment_date, p.status]),
          }
        : null;
      links = [{ label: "Open Payments", href: "/payments" }];
    } else if (intent === "hr") {
      const { data: att = [] } = await supabase
        .from("attendance")
        .select("attendance_date, status, working_hours, is_late")
        .eq("attendance_date", today)
        .limit(100);
      const { data: lvs = [] } = await supabase
        .from("leave_requests")
        .select("status")
        .eq("status", "Pending");
      const { data: hols = [] } = await supabase
        .from("company_holidays")
        .select("holiday_name, start_date, holiday_type")
        .gte("end_date", today)
        .eq("is_published", true)
        .order("start_date", { ascending: true })
        .limit(5);
      const present = (att ?? []).filter((a) => ["Present", "Work From Home"].includes(a.status)).length;
      answer = `Today (${today}): **${present}** present, **${(lvs ?? []).length}** pending leave request(s), **${(hols ?? []).length}** upcoming holiday(s).`;
      if ((hols ?? []).length && t.includes("holiday")) {
        table = {
          headers: ["Holiday", "Date", "Type"],
          rows: (hols ?? []).map((h) => [h.holiday_name, h.start_date, h.holiday_type]),
        };
      }
      links = [{ label: "Attendance", href: "/attendance" }, { label: "Leaves & Holidays", href: "/leaves" }];
    } else {
      const [leadsRes, projRes, payRes, holRes] = await Promise.all([
        supabase.from("leads").select("website_status, status").eq("is_deleted", false),
        supabase.from("projects").select("status"),
        supabase.from("payments").select("amount_received, balance_amount"),
        supabase.from("company_holidays").select("id", { count: "exact", head: true }).gte("end_date", today).eq("is_published", true),
      ]);
      const leads = leadsRes.data ?? [];
      const noWeb = leads.filter((l) => l.website_status === "No Website").length;
      const converted = leads.filter((l) => l.status === "Converted").length;
      const conv = leads.length ? ((converted / leads.length) * 100).toFixed(1) : "0.0";
      const activeP = (projRes.data ?? []).filter((p) => !["Completed", "Cancelled"].includes(p.status)).length;
      const rev = (payRes.data ?? []).reduce((s, p) => s + Number(p.amount_received || 0), 0);
      const bal = (payRes.data ?? []).reduce((s, p) => s + Number(p.balance_amount || 0), 0);
      answer = [
        `Live Business Summary as of **${today}**:`,
        `• **Leads:** ${leads.length} total (${noWeb} without website, ${conv}% conversion rate)`,
        `• **Projects:** ${activeP} active`,
        `• **Revenue:** ${fmtInr(rev)} collected, ${fmtInr(bal)} pending`,
        `• **Upcoming Holidays:** ${holRes.count ?? 0}`,
      ].join("\n");
      links = [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Leads", href: "/leads" },
        { label: "Projects", href: "/projects" },
      ];
    }

    const as_of = new Date().toISOString();
    await supabase.from("ai_chat_messages").insert({
      user_id: user.id,
      role: "assistant",
      content: answer,
      metadata: { intent, table, links, as_of },
    });

    return NextResponse.json({ answer, table, links, intent, as_of });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI query failed." },
      { status: 500 }
    );
  }
}
