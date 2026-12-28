"""
TK Employee Mobile App — Dedicated Employee-Self-Service REST Endpoints.
Strictly authenticated via Supabase JWT, server-timestamped (Asia/Kolkata),
and strictly isolated to the logged-in employee's own records.
"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import connection
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Attendance, CompanySettings, LeaveRequest, Notification, ProjectTask
from .serializers import AttendanceSerializer, LeaveRequestSerializer, NotificationSerializer, ProjectTaskSerializer

IST = ZoneInfo("Asia/Kolkata")


def _today_ist():
    return timezone.now().astimezone(IST).date()


def _now_time_ist():
    return timezone.now().astimezone(IST).time()


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mobile_check_in(request):
    user = request.user
    today = _today_ist()
    if Attendance.objects.filter(user_id=user.id, attendance_date=today, check_in_at__isnull=False).exists():
        return Response({"error": "You have already checked in today."}, status=status.HTTP_400_BAD_REQUEST)

    settings_row = CompanySettings.objects.filter(id=1).first()
    is_late = False
    if settings_row and settings_row.work_start_time:
        grace = int(settings_row.late_grace_minutes or 15)
        start_dt = datetime.combine(today, settings_row.work_start_time, tzinfo=IST) + timedelta(minutes=grace)
        is_late = timezone.now().astimezone(IST) > start_dt

    att_status = str(request.data.get("status") or "Present")
    if att_status not in ("Present", "Work From Home"):
        att_status = "Present"

    record, _ = Attendance.objects.update_or_create(
        user_id=user.id,
        attendance_date=today,
        defaults={
            "check_in_at": timezone.now(),
            "status": att_status,
            "is_late": is_late,
            "notes": request.data.get("notes") or None,
        },
    )
    return Response(AttendanceSerializer(record).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mobile_check_out(request):
    user = request.user
    today = _today_ist()
    record = Attendance.objects.filter(user_id=user.id, attendance_date=today).first()
    if not record or not record.check_in_at:
        return Response({"error": "No active check-in found for today."}, status=status.HTTP_400_BAD_REQUEST)
    if record.check_out_at:
        return Response({"error": "You have already checked out today."}, status=status.HTTP_400_BAD_REQUEST)

    break_mins = max(0, int(request.data.get("break_minutes") or 0))
    now_dt = timezone.now()
    elapsed_hours = max(0.0, (now_dt - record.check_in_at).total_seconds() / 3600.0 - break_mins / 60.0)

    record.check_out_at = now_dt
    record.break_minutes = break_mins
    record.working_hours = round(elapsed_hours, 2)
    if request.data.get("notes"):
        record.notes = request.data.get("notes")
    record.save(update_fields=["check_out_at", "break_minutes", "working_hours", "notes", "updated_at"])
    return Response(AttendanceSerializer(record).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mobile_attendance_my(request):
    rows = Attendance.objects.filter(user_id=request.user.id).order_by("-attendance_date")[:60]
    return Response(AttendanceSerializer(rows, many=True).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mobile_tasks_my(request):
    rows = ProjectTask.objects.select_related("project").filter(assigned_to_id=request.user.id).order_by("due_date", "-created_at")[:100]
    return Response(ProjectTaskSerializer(rows, many=True).data)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def mobile_task_status(request, pk):
    task = ProjectTask.objects.filter(id=pk, assigned_to_id=request.user.id).first()
    if not task:
        return Response({"error": "Task not found or not assigned to you."}, status=status.HTTP_404_NOT_FOUND)
    new_status = str(request.data.get("status") or "").strip()
    allowed = {"To Do", "In Progress", "Review", "Completed", "Blocked"}
    if new_status not in allowed:
        return Response({"error": "Invalid task status."}, status=status.HTTP_400_BAD_REQUEST)
    task.status = new_status
    if new_status == "Completed":
        task.progress_percentage = 100
    task.save(update_fields=["status", "progress_percentage", "updated_at"])
    return Response(ProjectTaskSerializer(task).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mobile_leaves_my(request):
    rows = LeaveRequest.objects.filter(user_id=request.user.id).order_by("-created_at")[:50]
    return Response(LeaveRequestSerializer(rows, many=True).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mobile_leave_balance(request):
    year = _today_ist().year
    with connection.cursor() as cur:
        cur.execute(
            """
            SELECT leave_type, allocated_days, used_days, remaining_days, year
            FROM public.leave_balances
            WHERE user_id = %s AND year = %s
            ORDER BY leave_type
            """,
            [str(request.user.id), year],
        )
        cols = [c[0] for c in cur.description]
        data = [dict(zip(cols, row)) for row in cur.fetchall()]
    return Response(data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mobile_company_holidays(_request):
    with connection.cursor() as cur:
        cur.execute(
            """
            SELECT id, holiday_name, start_date, end_date, holiday_type, description, applicable_scope
            FROM public.company_holidays
            WHERE is_published = true AND status = 'Active'
            ORDER BY start_date ASC
            """
        )
        cols = [c[0] for c in cur.description]
        data = [dict(zip(cols, row)) for row in cur.fetchall()]
    return Response(data)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def mobile_notification_read(request, pk):
    notif = Notification.objects.filter(id=pk, user_id=request.user.id).first()
    if not notif:
        return Response({"error": "Notification not found."}, status=status.HTTP_404_NOT_FOUND)
    notif.is_read = True
    notif.save(update_fields=["is_read"])
    return Response(NotificationSerializer(notif).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mobile_register_device(request):
    token = str(request.data.get("device_token") or "").strip()
    platform = str(request.data.get("platform") or "android").lower()
    if not token or platform not in ("android", "ios", "web"):
        return Response({"error": "Valid device_token and platform required."}, status=status.HTTP_400_BAD_REQUEST)
    with connection.cursor() as cur:
        cur.execute(
            """
            INSERT INTO public.employee_devices (user_id, device_token, platform, is_active)
            VALUES (%s, %s, %s, true)
            ON CONFLICT (device_token) DO UPDATE
              SET user_id = EXCLUDED.user_id,
                  platform = EXCLUDED.platform,
                  is_active = true,
                  updated_at = now()
            """,
            [str(request.user.id), token, platform],
        )
    return Response({"ok": True})


ALLOWED_LEAVE_TYPES = {
    "Casual Leave",
    "Sick Leave",
    "Earned Leave",
    "Personal Leave",
    "Unpaid Leave",
    "Optional Holiday",
}
ALLOWED_LEAVE_DURATIONS = {"Full Day", "First Half", "Second Half"}


def _calculate_working_days(start_d, end_d, duration_type: str) -> float:
    if duration_type in ("First Half", "Second Half"):
        return 0.5
    with connection.cursor() as cur:
        cur.execute(
            """
            SELECT start_date, end_date
            FROM public.company_holidays
            WHERE is_published = true AND status = 'Active'
              AND end_date >= %s AND start_date <= %s
            """,
            [start_d, end_d],
        )
        holidays = set()
        for h_start, h_end in cur.fetchall():
            d = h_start
            while d <= h_end:
                holidays.add(d)
                d += timedelta(days=1)

    total = 0.0
    cur_d = start_d
    while cur_d <= end_d:
        # 5 = Saturday, 6 = Sunday
        if cur_d.weekday() < 5 and cur_d not in holidays:
            total += 1.0
        cur_d += timedelta(days=1)
    return total


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mobile_leave_apply(request):
    user = request.user
    leave_type = str(request.data.get("leave_type") or "Casual Leave").strip()
    if leave_type not in ALLOWED_LEAVE_TYPES:
        return Response({"error": "Invalid leave type."}, status=status.HTTP_400_BAD_REQUEST)

    duration_type = str(request.data.get("duration_type") or "Full Day").strip()
    if duration_type not in ALLOWED_LEAVE_DURATIONS:
        return Response({"error": "Invalid leave duration."}, status=status.HTTP_400_BAD_REQUEST)

    reason = str(request.data.get("reason") or "").strip()
    if not reason:
        return Response({"error": "Reason is required."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        start_d = datetime.strptime(str(request.data.get("start_date") or "").strip(), "%Y-%m-%d").date()
        end_raw = str(request.data.get("end_date") or start_d.isoformat()).strip()
        end_d = start_d if duration_type != "Full Day" else datetime.strptime(end_raw, "%Y-%m-%d").date()
    except ValueError:
        return Response({"error": "Dates must be in YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)

    if end_d < start_d:
        return Response({"error": "End date cannot be before start date."}, status=status.HTTP_400_BAD_REQUEST)

    # Prevent overlapping Pending or Approved leave requests
    has_overlap = LeaveRequest.objects.filter(
        user_id=user.id,
        status__in=("Pending", "Approved"),
        start_date__lte=end_d,
        end_date__gte=start_d,
    ).exists()
    if has_overlap:
        return Response(
            {"error": "You already have a pending or approved leave request overlapping these dates."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    days_count = _calculate_working_days(start_d, end_d, duration_type)
    if days_count <= 0:
        return Response(
            {"error": "Selected dates fall entirely on weekends or company holidays."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    leave = LeaveRequest.objects.create(
        user_id=user.id,
        leave_type=leave_type,
        start_date=start_d,
        end_date=end_d,
        duration_type=duration_type,
        days_count=days_count,
        reason=reason,
        status="Pending",
    )

    # Notify active HR / Admin / Super Admin reviewers in ERP
    with connection.cursor() as cur:
        cur.execute(
            """
            SELECT DISTINCT ur.user_id
            FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE r.slug IN ('super_admin', 'admin', 'hr_manager', 'sales_manager', 'project_manager')
              AND ur.user_id <> %s
            """,
            [str(user.id)],
        )
        reviewer_ids = [row[0] for row in cur.fetchall()]
        for rid in reviewer_ids:
            cur.execute(
                """
                INSERT INTO public.notifications (user_id, type, title, message, link_url)
                VALUES (%s, 'leave_request', %s, %s, '/leaves')
                """,
                [
                    str(rid),
                    f"New Leave Request: {user.full_name or user.email}",
                    f"{leave_type} ({days_count:g}d) from {start_d} to {end_d}",
                ],
            )

    return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mobile_leave_cancel(request, pk):
    leave = LeaveRequest.objects.filter(id=pk, user_id=request.user.id).first()
    if not leave:
        return Response({"error": "Leave request not found."}, status=status.HTTP_404_NOT_FOUND)
    if leave.status != "Pending":
        return Response({"error": "Only pending leave requests can be cancelled."}, status=status.HTTP_400_BAD_REQUEST)
    leave.status = "Cancelled"
    leave.save(update_fields=["status", "updated_at"])
    return Response(LeaveRequestSerializer(leave).data)
