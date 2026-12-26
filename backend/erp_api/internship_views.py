"""
Internship Management REST API endpoints (RBAC-enforced, reusing Supabase auth).
Covers: Programs, Applications, Intern Dashboard, Evaluations, and Certificates.
"""
from django.db import connection
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


def _query_all(sql: str, params: list | None = None):
    with connection.cursor() as cur:
        cur.execute(sql, params or [])
        cols = [c[0] for c in cur.description]
        return [dict(zip(cols, row)) for row in cur.fetchall()]


def _is_hr_or_admin(user) -> bool:
    return user.has_role("super_admin") or user.has_role("admin") or user.has_role("hr_manager")


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def internship_programs_list(_request):
    rows = _query_all(
        """
        SELECT p.*, m.full_name AS mentor_name
        FROM public.internship_programs p
        LEFT JOIN public.profiles m ON m.id = p.mentor_id
        ORDER BY p.created_at DESC
        """
    )
    return Response(rows)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def intern_dashboard_me(request):
    """Returns the logged-in intern's own program, mentor, evaluation, and certificate."""
    uid = str(request.user.id)
    profiles = _query_all(
        """
        SELECT ip.*, pr.title AS program_title, pr.duration_label, pr.domain,
               m.full_name AS mentor_name, m.email AS mentor_email
        FROM public.intern_profiles ip
        LEFT JOIN public.internship_programs pr ON pr.id = ip.program_id
        LEFT JOIN public.profiles m ON m.id = ip.mentor_id
        WHERE ip.profile_id = %s
        LIMIT 1
        """,
        [uid],
    )
    if not profiles:
        return Response({"intern": None, "evaluation": None, "certificate": None})

    intern = profiles[0]
    evals = _query_all(
        """
        SELECT * FROM public.internship_evaluations
        WHERE intern_id = %s
        ORDER BY evaluated_at DESC
        LIMIT 1
        """,
        [str(intern["id"])],
    )
    certs = _query_all(
        "SELECT * FROM public.internship_certificates WHERE intern_id = %s LIMIT 1",
        [str(intern["id"])],
    )
    return Response({
        "intern": intern,
        "evaluation": evals[0] if evals else None,
        "certificate": certs[0] if certs else None,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def internship_applications_list(request):
    if not _is_hr_or_admin(request.user):
        return Response({"error": "Forbidden: HR or Admin role required."}, status=status.HTTP_403_FORBIDDEN)
    rows = _query_all(
        """
        SELECT a.*, p.title AS program_title
        FROM public.internship_applications a
        LEFT JOIN public.internship_programs p ON p.id = a.program_id
        ORDER BY a.created_at DESC
        """
    )
    return Response(rows)
