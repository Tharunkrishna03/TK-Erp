"""
TK AI Assistant — Read-only, RBAC-enforced ERP intelligence engine.
Retrieves live records directly from Supabase PostgreSQL using predefined,
parameterized Django ORM queries (never executes unrestricted SQL).
"""
from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.db.models import Count, Q, Sum
from django.utils import timezone

from .models import (
    ActivityLog,
    Attendance,
    Client,
    Followup,
    Lead,
    LeaveRequest,
    Meeting,
    Payment,
    Project,
    ProjectTask,
    Quotation,
)

# ---------------------------------------------------------------------------
# RBAC Helpers (server-side enforcement — never trusts prompt instructions)
# ---------------------------------------------------------------------------
def _is_full_admin(user) -> bool:
    return user.has_role("super_admin") or user.has_role("admin")


def _can_view_leads(user) -> bool:
    return _is_full_admin(user) or user.has_role("sales_manager") or user.has_role("bde")


def _can_view_payments(user) -> bool:
    return _is_full_admin(user) or user.has_role("sales_manager") or user.has_role("project_manager")


def _can_view_hr(user) -> bool:
    return _is_full_admin(user) or user.has_role("hr_manager")


def _can_view_projects(user) -> bool:
    return _is_full_admin(user) or user.has_role("project_manager") or user.has_role("developer")


def _leads_qs(user):
    qs = Lead.objects.filter(is_deleted=False)
    if _is_full_admin(user) or user.has_role("sales_manager"):
        return qs
    return qs.filter(Q(assigned_to_id=user.id) | Q(created_by_id=user.id))


def _followups_qs(user):
    qs = Followup.objects.select_related("lead", "assigned_to")
    if _is_full_admin(user) or user.has_role("sales_manager"):
        return qs
    return qs.filter(assigned_to_id=user.id)


def _projects_qs(user):
    qs = Project.objects.select_related("client", "project_manager")
    if _is_full_admin(user) or user.has_role("project_manager"):
        return qs
    return qs.filter(project_manager_id=user.id)


def _tasks_qs(user):
    qs = ProjectTask.objects.select_related("project", "assigned_to")
    if _is_full_admin(user) or user.has_role("project_manager"):
        return qs
    return qs.filter(assigned_to_id=user.id)


def _fmt_inr(val) -> str:
    num = float(val or 0)
    return f"₹{num:,.0f}" if num.is_integer() else f"₹{num:,.2f}"


# ---------------------------------------------------------------------------
# Intent Detection (uses previous assistant context for follow-up questions)
# ---------------------------------------------------------------------------
def detect_intent(message: str, last_intent: str | None = None) -> str:
    text = message.lower().strip()

    # Direct module matches
    if any(k in text for k in ("summary", "overview", "compare", "performance", "analytics", "report")):
        return "summary"
    if any(k in text for k in ("holiday", "present", "absent", "attendance", "leave", "who is in", "employee")):
        return "hr"
    if any(k in text for k in ("payment", "revenue", "paid", "outstanding", "balance", "invoice", "pending amount")):
        return "payments"
    if any(k in text for k in ("quotation", "quote", "proposal", "converted quote")):
        return "quotations"
    if any(k in text for k in ("meeting", "session", "appointment")):
        return "meetings"
    if any(k in text for k in ("follow-up", "followup", "follow up", "overdue", "immediate contact")):
        return "followups"
    if any(k in text for k in ("project", "task", "milestone", "developer", "deadline", "delayed")):
        return "projects"
    if any(k in text for k in ("lead", "business", "website", "interested", "not contacted", "prospect", "client")):
        return "leads"

    # Follow-up memory fallback ("how many of them...", "show their names")
    if last_intent and any(k in text for k in ("them", "those", "their", "list", "show", "names", "which", "details")):
        return last_intent

    return "summary"


# ---------------------------------------------------------------------------
# Tool Functions (strictly read-only, capped result sizes)
# ---------------------------------------------------------------------------
def _handle_leads(user, message: str) -> dict[str, Any]:
    if not _can_view_leads(user):
        return {
            "answer": "You do not have permission to view Lead records with your current role.",
            "table": None,
            "links": [],
        }

    text = message.lower()
    today = timezone.localdate()
    month_start = today.replace(day=1)
    qs = _leads_qs(user)

    total = qs.count()
    no_web = qs.filter(website_status="No Website")
    interested = qs.filter(status="Interested")
    not_contacted = qs.filter(status__in=["New", "Not Contacted"])
    this_month = qs.filter(created_at__date__gte=month_start)

    if "without website" in text or "no website" in text:
        rows = list(no_web.order_by("-created_at")[:15])
        return {
            "answer": f"You have **{no_web.count()}** business(es) without a website out of **{total}** total authorized leads.",
            "table": {
                "headers": ["Code", "Business Name", "City", "Status", "Mobile"],
                "rows": [[l.lead_code, l.business_name, l.city or "—", l.status, l.mobile or "—"] for l in rows],
            },
            "links": [{"label": "Open Leads", "href": "/leads"}],
        }

    if "interested" in text:
        rows = list(interested.order_by("-created_at")[:15])
        return {
            "answer": f"**{interested.count()}** of your **{total}** leads currently have **Interested** status.",
            "table": {
                "headers": ["Code", "Business Name", "City", "Website Status", "Mobile"],
                "rows": [[l.lead_code, l.business_name, l.city or "—", l.website_status, l.mobile or "—"] for l in rows],
            },
            "links": [{"label": "Open Leads", "href": "/leads"}],
        }

    if "not contacted" in text:
        rows = list(not_contacted.order_by("-created_at")[:15])
        return {
            "answer": f"**{not_contacted.count()}** lead(s) have not been contacted yet.",
            "table": {
                "headers": ["Code", "Business Name", "City", "Status", "Mobile"],
                "rows": [[l.lead_code, l.business_name, l.city or "—", l.status, l.mobile or "—"] for l in rows],
            },
            "links": [{"label": "Open Leads", "href": "/leads"}],
        }

    if "most leads" in text or "top employee" in text or "best" in text:
        if not (_is_full_admin(user) or user.has_role("sales_manager")):
            return {"answer": "Team lead rankings are restricted to Managers and Admins.", "table": None, "links": []}
        top = list(
            qs.exclude(assigned_to__isnull=True)
            .values("assigned_to__full_name", "assigned_to__email")
            .annotate(cnt=Count("id"))
            .order_by("-cnt")[:10]
        )
        return {
            "answer": "Here is the lead count by employee based on live records." if top else "No leads are assigned to employees yet.",
            "table": {
                "headers": ["Employee", "Assigned Leads"],
                "rows": [[r["assigned_to__full_name"] or r["assigned_to__email"], str(r["cnt"])] for r in top],
            } if top else None,
            "links": [{"label": "Open Leads", "href": "/leads"}],
        }

    rows = list(qs.order_by("-created_at")[:15])
    return {
        "answer": (
            f"You currently have **{total}** authorized lead(s): "
            f"**{no_web.count()}** without a website, **{interested.count()}** interested, "
            f"**{not_contacted.count()}** not contacted, and **{this_month.count()}** added this month."
        ),
        "table": {
            "headers": ["Code", "Business Name", "Website", "Status", "City"],
            "rows": [[l.lead_code, l.business_name, l.website_status, l.status, l.city or "—"] for l in rows],
        } if rows else None,
        "links": [{"label": "Open Lead Management", "href": "/leads"}],
    }


def _handle_followups(user, message: str) -> dict[str, Any]:
    if not _can_view_leads(user):
        return {"answer": "You do not have permission to view Follow-up records.", "table": None, "links": []}
    today = timezone.localdate()
    week_start = today - timedelta(days=7)
    qs = _followups_qs(user)

    today_items = list(qs.filter(status="Pending", followup_date=today).order_by("followup_time")[:15])
    overdue_items = list(qs.filter(status="Pending", followup_date__lt=today).order_by("followup_date")[:15])
    completed_week = qs.filter(status="Completed", completed_at__date__gte=week_start).count()

    text = message.lower()
    if "overdue" in text or "immediate" in text:
        rows = overdue_items
        label = f"There are **{len(rows)}** overdue follow-up(s) requiring immediate attention."
    elif "today" in text:
        rows = today_items
        label = f"You have **{len(rows)}** follow-up(s) scheduled for today ({today})."
    else:
        rows = (overdue_items + today_items)[:15]
        label = f"Follow-up summary: **{len(today_items)}** due today, **{len(overdue_items)}** overdue, and **{completed_week}** completed in the last 7 days."

    return {
        "answer": label,
        "table": {
            "headers": ["Business", "Date", "Method", "Status", "Purpose"],
            "rows": [[f.lead.business_name, str(f.followup_date), f.contact_method, f.status, f.purpose or "—"] for f in rows],
        } if rows else None,
        "links": [{"label": "Open Follow-ups", "href": "/followups"}],
    }


def _handle_meetings(user, _message: str) -> dict[str, Any]:
    if not _can_view_leads(user):
        return {"answer": "You do not have permission to view Meetings.", "table": None, "links": []}
    today = timezone.localdate()
    qs = Meeting.objects.all()
    if not (_is_full_admin(user) or user.has_role("sales_manager")):
        qs = qs.filter(assigned_to_id=user.id)

    today_cnt = qs.filter(meeting_date=today).count()
    upcoming = list(qs.filter(meeting_date__gte=today).order_by("meeting_date", "start_time")[:15])
    return {
        "answer": f"You have **{today_cnt}** meeting(s) today and **{len(upcoming)}** upcoming meeting(s).",
        "table": {
            "headers": ["Business", "Title", "Date", "Time", "Status"],
            "rows": [[m.business_name, m.title, str(m.meeting_date), str(m.start_time)[:5], m.status] for m in upcoming],
        } if upcoming else None,
        "links": [{"label": "Open Meetings", "href": "/meetings"}],
    }


def _handle_quotations(user, message: str) -> dict[str, Any]:
    if not _can_view_leads(user):
        return {"answer": "You do not have permission to view Quotations.", "table": None, "links": []}
    today = timezone.localdate()
    month_start = today.replace(day=1)
    qs = Quotation.objects.all()
    total = qs.count()
    accepted = qs.filter(status="Accepted").count()
    pending = qs.filter(status__in=["Draft", "Pending Approval"])
    this_month = qs.filter(quotation_date__gte=month_start).count()
    conv = round((accepted / total) * 100, 1) if total > 0 else 0.0

    rows = list((pending if "pending" in message.lower() else qs).order_by("-created_at")[:15])
    return {
        "answer": (
            f"Quotations: **{total}** total (**{this_month}** this month), "
            f"**{pending.count()}** pending approval/draft, **{accepted}** accepted "
            f"(**{conv}%** conversion rate)."
        ),
        "table": {
            "headers": ["Number", "Client", "Total", "Status", "Date"],
            "rows": [[q.quotation_number, q.client_business_name, _fmt_inr(q.grand_total), q.status, str(q.quotation_date)] for q in rows],
        } if rows else None,
        "links": [{"label": "Open Quotations", "href": "/quotations"}],
    }


def _handle_projects(user, message: str) -> dict[str, Any]:
    if not _can_view_projects(user):
        return {"answer": "You do not have permission to view Projects & Tasks.", "table": None, "links": []}
    today = timezone.localdate()
    pqs = _projects_qs(user)
    tqs = _tasks_qs(user)
    active = pqs.exclude(status__in=["Completed", "Cancelled"])
    delayed = active.filter(expected_delivery_date__lt=today)
    pending_tasks = tqs.exclude(status="Completed")

    if "task" in message.lower() or "developer" in message.lower():
        rows = list(pending_tasks.order_by("due_date")[:15])
        return {
            "answer": f"There are **{pending_tasks.count()}** pending task(s) across your authorized projects.",
            "table": {
                "headers": ["Task", "Project", "Assignee", "Due", "Status"],
                "rows": [[t.title, t.project.name, t.assigned_to.full_name if t.assigned_to else "Unassigned", str(t.due_date or "—"), t.status] for t in rows],
            } if rows else None,
            "links": [{"label": "Open Tasks", "href": "/tasks"}],
        }

    rows = list((delayed if "delay" in message.lower() else active).order_by("expected_delivery_date")[:15])
    return {
        "answer": f"Projects: **{active.count()}** active, **{delayed.count()}** delayed, and **{pending_tasks.count()}** pending task(s).",
        "table": {
            "headers": ["Code", "Project", "Client", "Progress", "Status", "Deadline"],
            "rows": [[p.project_code, p.name, p.client.business_name, f"{p.progress_percentage}%", p.status, str(p.expected_delivery_date or "—")] for p in rows],
        } if rows else None,
        "links": [{"label": "Open Projects", "href": "/projects"}],
    }


def _handle_payments(user, _message: str) -> dict[str, Any]:
    if not _can_view_payments(user):
        return {"answer": "Financial & payment data is restricted to Admin, Sales Manager, and Project Manager roles.", "table": None, "links": []}
    today = timezone.localdate()
    month_start = today.replace(day=1)
    qs = Payment.objects.select_related("client", "project")
    agg = qs.aggregate(rev=Sum("amount_received"), bal=Sum("balance_amount"))
    month_rev = qs.filter(payment_date__gte=month_start).aggregate(rev=Sum("amount_received"))["rev"] or 0
    rows = list(qs.order_by("-payment_date")[:15])
    return {
        "answer": (
            f"Total revenue collected: **{_fmt_inr(agg['rev'])}** "
            f"(**{_fmt_inr(month_rev)}** this month). "
            f"Outstanding balance: **{_fmt_inr(agg['bal'])}**."
        ),
        "table": {
            "headers": ["Invoice", "Client", "Received", "Balance", "Status"],
            "rows": [[p.invoice_number, p.client.business_name, _fmt_inr(p.amount_received), _fmt_inr(p.balance_amount), p.status] for p in rows],
        } if rows else None,
        "links": [{"label": "Open Payments", "href": "/payments"}],
    }


def _handle_hr(user, _message: str) -> dict[str, Any]:
    today = timezone.localdate()
    if _can_view_hr(user):
        att = Attendance.objects.select_related("user").filter(attendance_date=today)
        present = att.filter(status__in=["Present", "Work From Home"]).count()
        absent = att.filter(status="Absent").count()
        pending_leaves = LeaveRequest.objects.select_related("user").filter(status="Pending").count()
        rows = list(att[:15])
        return {
            "answer": f"Today ({today}): **{present}** present, **{absent}** absent, **{pending_leaves}** pending leave request(s).",
            "table": {
                "headers": ["Employee", "Status", "Hours", "Late"],
                "rows": [[a.user.full_name or a.user.email, a.status, f"{a.working_hours}h", "Yes" if a.is_late else "No"] for a in rows],
            } if rows else None,
            "links": [
                {"label": "Attendance", "href": "/attendance"},
                {"label": "Leaves & Holidays", "href": "/leaves"},
            ],
        }

    # Regular employee sees only their own attendance
    mine = list(Attendance.objects.filter(user_id=user.id).order_by("-attendance_date")[:7])
    return {
        "answer": "Here is your recent attendance history (company-wide HR records are restricted to HR & Admin).",
        "table": {
            "headers": ["Date", "Status", "Hours"],
            "rows": [[str(a.attendance_date), a.status, f"{a.working_hours}h"] for a in mine],
        } if mine else None,
        "links": [{"label": "My Attendance", "href": "/attendance"}],
    }


def _handle_summary(user, _message: str) -> dict[str, Any]:
    today = timezone.localdate()
    month_start = today.replace(day=1)
    bullets = []
    links = [{"label": "Dashboard", "href": "/dashboard"}]

    if _can_view_leads(user):
        lqs = _leads_qs(user)
        total_leads = lqs.count()
        no_web = lqs.filter(website_status="No Website").count()
        converted = lqs.filter(status="Converted").count()
        conv_rate = round((converted / total_leads) * 100, 1) if total_leads > 0 else 0.0
        bullets.append(f"• **Leads:** {total_leads} total ({no_web} without website, {conv_rate}% conversion rate)")
        links.append({"label": "Leads", "href": "/leads"})

    if _can_view_projects(user):
        active_p = _projects_qs(user).exclude(status__in=["Completed", "Cancelled"]).count()
        pending_t = _tasks_qs(user).exclude(status="Completed").count()
        bullets.append(f"• **Projects:** {active_p} active, {pending_t} pending task(s)")
        links.append({"label": "Projects", "href": "/projects"})

    if _can_view_payments(user):
        agg = Payment.objects.aggregate(rev=Sum("amount_received"), bal=Sum("balance_amount"))
        month_rev = Payment.objects.filter(payment_date__gte=month_start).aggregate(rev=Sum("amount_received"))["rev"] or 0
        bullets.append(f"• **Revenue:** {_fmt_inr(agg['rev'])} total ({_fmt_inr(month_rev)} this month), {_fmt_inr(agg['bal'])} pending")
        links.append({"label": "Payments", "href": "/payments"})

    if _can_view_hr(user):
        present = Attendance.objects.filter(attendance_date=today, status__in=["Present", "Work From Home"]).count()
        pending_leaves = LeaveRequest.objects.filter(status="Pending").count()
        bullets.append(f"• **Team Today:** {present} present, {pending_leaves} pending leave request(s)")

    return {
        "answer": f"Live Business Summary as of **{today}**:\n\n" + ("\n".join(bullets) if bullets else "No modules authorized for your current role."),
        "table": None,
        "links": links,
    }


def answer_question(user, message: str, last_intent: str | None = None) -> dict[str, Any]:
    intent = detect_intent(message, last_intent=last_intent)
    handlers = {
        "leads": _handle_leads,
        "followups": _handle_followups,
        "meetings": _handle_meetings,
        "quotations": _handle_quotations,
        "projects": _handle_projects,
        "payments": _handle_payments,
        "hr": _handle_hr,
        "summary": _handle_summary,
    }
    result = handlers.get(intent, _handle_summary)(user, message)
    result["intent"] = intent
    result["as_of"] = timezone.now().isoformat()

    # Audit AI tool usage (never logs passwords or tokens)
    try:
        ActivityLog.objects.create(
            user_id=user.id,
            action=f"ai_query:{intent}",
            module="ai_assistant",
            record_id=None,
        )
    except Exception:
        pass

    return result
