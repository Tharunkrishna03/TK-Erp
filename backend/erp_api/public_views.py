"""
Public, rate-limited intake endpoints for the TK Infotechsoft corporate website.
Strictly write-only for form submissions (no public GET on leads or applications).
"""
from django.db import connection
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .models import Lead


class PublicFormThrottle(AnonRateThrottle):
    rate = "20/hour"


def _notify_roles(role_slugs: tuple[str, ...], notif_type: str, title: str, message: str, link_url: str):
    placeholders = ",".join(["%s"] * len(role_slugs))
    with connection.cursor() as cur:
        cur.execute(
            f"""
            SELECT DISTINCT ur.user_id
            FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE r.slug IN ({placeholders})
            """,
            list(role_slugs),
        )
        for (uid,) in cur.fetchall():
            cur.execute(
                """
                INSERT INTO public.notifications (user_id, type, title, message, link_url)
                VALUES (%s, %s, %s, %s, %s)
                """,
                [str(uid), notif_type, title, message, link_url],
            )


@api_view(["GET"])
@permission_classes([AllowAny])
def public_internship_programs(_request):
    """Returns active internship tracks for the corporate website Careers / Internship page."""
    with connection.cursor() as cur:
        cur.execute(
            """
            SELECT id, program_code, title, department, domain, internship_type,
                   duration_label, vacancies, is_paid, stipend_amount,
                   start_date, end_date, application_deadline, description
            FROM public.internship_programs
            WHERE status = 'Active'
            ORDER BY created_at DESC
            """
        )
        cols = [c[0] for c in cur.description]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]
    return Response(rows)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PublicFormThrottle])
def public_lead_submit(request):
    """Receives contact / inquiry form submissions from the corporate website into ERP leads."""
    # Optional honeypot anti-spam field
    if str(request.data.get("website_hp") or "").strip():
        return Response({"ok": True}, status=status.HTTP_201_CREATED)

    business_name = str(
        request.data.get("business_name")
        or request.data.get("company")
        or request.data.get("name")
        or ""
    ).strip()
    if not business_name or len(business_name) < 2:
        return Response(
            {"error": "Name or business name is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    contact_person = str(request.data.get("contact_person") or request.data.get("name") or "").strip() or None
    mobile = "".join(ch for ch in str(request.data.get("mobile") or request.data.get("phone") or "") if ch.isdigit())[:15] or None
    whatsapp = "".join(ch for ch in str(request.data.get("whatsapp") or mobile or "") if ch.isdigit())[:15] or None
    email = str(request.data.get("email") or "").strip().lower() or None
    city = str(request.data.get("city") or "").strip() or None
    state = str(request.data.get("state") or "").strip() or None
    category = str(request.data.get("business_category") or request.data.get("service") or "").strip() or None
    notes = str(request.data.get("notes") or request.data.get("message") or "").strip() or None

    lead = Lead.objects.create(
        business_name=business_name[:180],
        contact_person=contact_person[:150] if contact_person else None,
        mobile=mobile,
        whatsapp=whatsapp,
        email=email[:180] if email else None,
        city=city[:100] if city else None,
        state=state[:100] if state else None,
        business_category=category[:100] if category else None,
        additional_notes=notes[:2000] if notes else None,
        lead_source="Website",
        website_status="Unknown",
        priority="Medium",
        status="New",
    )

    _notify_roles(
        ("super_admin", "admin", "sales_manager"),
        "website_lead",
        f"New Website Inquiry: {lead.business_name}",
        f"{contact_person or lead.business_name}{f' · {mobile}' if mobile else ''}",
        "/leads",
    )

    return Response(
        {"ok": True, "lead_code": lead.lead_code, "message": "Thank you! Our team will contact you shortly."},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PublicFormThrottle])
def public_internship_apply(request):
    """Receives internship applications from the corporate website into ERP internship_applications."""
    if str(request.data.get("website_hp") or "").strip():
        return Response({"ok": True}, status=status.HTTP_201_CREATED)

    candidate_name = str(request.data.get("candidate_name") or request.data.get("name") or "").strip()
    email = str(request.data.get("email") or "").strip().lower()
    if not candidate_name or len(candidate_name) < 2:
        return Response({"error": "Candidate name is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not email or "@" not in email:
        return Response({"error": "Valid email address is required."}, status=status.HTTP_400_BAD_REQUEST)

    program_id = str(request.data.get("program_id") or "").strip() or None
    mobile = "".join(ch for ch in str(request.data.get("mobile") or request.data.get("phone") or "") if ch.isdigit())[:15] or None
    college = str(request.data.get("college") or "").strip() or None
    degree = str(request.data.get("degree") or "").strip() or None
    department = str(request.data.get("department") or "").strip() or None
    skills = str(request.data.get("skills") or "").strip() or None
    resume_url = str(request.data.get("resume_url") or "").strip() or None
    grad_year_raw = request.data.get("graduation_year")
    grad_year = None
    if grad_year_raw not in (None, ""):
        try:
            grad_year = int(grad_year_raw)
        except (TypeError, ValueError):
            grad_year = None

    with connection.cursor() as cur:
        cur.execute(
            """
            INSERT INTO public.internship_applications (
                program_id, candidate_name, email, mobile, college, degree,
                department, graduation_year, skills, resume_url, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Applied')
            RETURNING id
            """,
            [
                program_id,
                candidate_name[:150],
                email[:180],
                mobile,
                college[:180] if college else None,
                degree[:100] if degree else None,
                department[:100] if department else None,
                grad_year,
                skills[:500] if skills else None,
                resume_url[:500] if resume_url else None,
            ],
        )
        app_id = str(cur.fetchone()[0])

    _notify_roles(
        ("super_admin", "admin", "hr_manager"),
        "internship_application",
        f"New Internship Application: {candidate_name}",
        f"{email}{f' · {college}' if college else ''}",
        "/internships",
    )

    return Response(
        {"ok": True, "id": app_id, "message": "Application submitted successfully!"},
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def public_website_content(_request):
    """Returns live CMS content edited in TK ERP Admin for the corporate website."""
    with connection.cursor() as cur:
        cur.execute("SELECT section_key, content FROM public.website_content")
        data = {key: content for key, content in cur.fetchall()}
    return Response(data)

