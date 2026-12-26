from django.db.models import Sum
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import (
    ActivityLog,
    AiChatMessage,
    Attendance,
    Client,
    CompanySettings,
    Employee,
    Followup,
    Lead,
    LeaveRequest,
    Meeting,
    Notification,
    Payment,
    Project,
    ProjectMilestone,
    ProjectTask,
    Quotation,
    Role,
)
from .serializers import (
    ActivityLogSerializer,
    AttendanceSerializer,
    ClientSerializer,
    CompanySettingsSerializer,
    EmployeeSerializer,
    FollowupSerializer,
    LeadSerializer,
    LeaveRequestSerializer,
    MeetingSerializer,
    NotificationSerializer,
    PaymentSerializer,
    ProfileSerializer,
    ProjectMilestoneSerializer,
    ProjectSerializer,
    ProjectTaskSerializer,
    QuotationSerializer,
    RoleSerializer,
)


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(_request):
    return Response({"status": "ok", "service": "TK Web Development Services ERP API"})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def auth_me(request):
    user = request.user
    return Response({
        "profile": ProfileSerializer(user.profile).data,
        "roles": user.roles,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_stats(_request):
    today = timezone.localdate()
    leads_qs = Lead.objects.filter(is_deleted=False)
    quotes_qs = Quotation.objects.all()
    projects_qs = Project.objects.all()
    pay_agg = Payment.objects.aggregate(
        revenue=Sum("amount_received"),
        pending=Sum("balance_amount"),
    )
    return Response({
        "total_leads": leads_qs.count(),
        "new_leads": leads_qs.filter(status="New").count(),
        "no_website_leads": leads_qs.filter(website_status="No Website").count(),
        "interested_leads": leads_qs.filter(status="Interested").count(),
        "upcoming_meetings": Meeting.objects.filter(meeting_date__gte=today).count(),
        "quotations_sent": quotes_qs.filter(status__in=["Sent to Client", "Viewed"]).count(),
        "quotations_approved": quotes_qs.filter(status__in=["Approved Internally", "Accepted"]).count(),
        "projects_running": projects_qs.exclude(status__in=["Completed", "Cancelled"]).count(),
        "projects_completed": projects_qs.filter(status="Completed").count(),
        "total_revenue": float(pay_agg["revenue"] or 0),
        "pending_payments": float(pay_agg["pending"] or 0),
        "total_employees": Employee.objects.count(),
        "present_today": Attendance.objects.filter(attendance_date=today, status__in=["Present", "Work From Home"]).count(),
        "pending_tasks": ProjectTask.objects.exclude(status="Completed").count(),
    })


class LeadViewSet(viewsets.ModelViewSet):
    serializer_class = LeadSerializer
    queryset = Lead.objects.filter(is_deleted=False).order_by("-created_at")


class FollowupViewSet(viewsets.ModelViewSet):
    serializer_class = FollowupSerializer
    queryset = Followup.objects.select_related("lead").order_by("followup_date")


class MeetingViewSet(viewsets.ModelViewSet):
    serializer_class = MeetingSerializer
    queryset = Meeting.objects.select_related("lead").order_by("-meeting_date")


class ClientViewSet(viewsets.ModelViewSet):
    serializer_class = ClientSerializer
    queryset = Client.objects.all().order_by("-created_at")


class QuotationViewSet(viewsets.ModelViewSet):
    serializer_class = QuotationSerializer
    queryset = Quotation.objects.all().order_by("-created_at")


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    queryset = Project.objects.select_related("client").order_by("-created_at")


class ProjectMilestoneViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectMilestoneSerializer
    queryset = ProjectMilestone.objects.select_related("project").order_by("sequence_order")


class ProjectTaskViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectTaskSerializer
    queryset = ProjectTask.objects.select_related("project").order_by("-created_at")


class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class = PaymentSerializer
    queryset = Payment.objects.select_related("client", "project").order_by("-payment_date")


class EmployeeViewSet(viewsets.ModelViewSet):
    serializer_class = EmployeeSerializer
    queryset = Employee.objects.all().order_by("-created_at")


class AttendanceViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceSerializer
    queryset = Attendance.objects.select_related("user").order_by("-attendance_date")


class LeaveRequestViewSet(viewsets.ModelViewSet):
    serializer_class = LeaveRequestSerializer
    queryset = LeaveRequest.objects.select_related("user").order_by("-created_at")


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user_id=self.request.user.id).order_by("-created_at")


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ActivityLogSerializer
    queryset = ActivityLog.objects.all().order_by("-created_at")


class RoleViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = RoleSerializer
    queryset = Role.objects.all().order_by("name")


class CompanySettingsViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySettingsSerializer
    queryset = CompanySettings.objects.all()


# ---------------------------------------------------------------------------
# TK AI Assistant Endpoints (strictly authenticated & user-isolated)
# ---------------------------------------------------------------------------
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def ai_chat(request):
    from .ai_assistant import answer_question

    message = str(request.data.get("message") or "").strip()
    if not message:
        return Response({"error": "Message is required."}, status=400)
    if len(message) > 1000:
        return Response({"error": "Message too long (max 1000 characters)."}, status=400)

    # Read last assistant intent for follow-up conversation memory
    last_msg = (
        AiChatMessage.objects.filter(user_id=request.user.id, role="assistant")
        .order_by("-created_at")
        .first()
    )
    last_intent = (last_msg.metadata or {}).get("intent") if last_msg else None

    AiChatMessage.objects.create(user_id=request.user.id, role="user", content=message, metadata={})
    result = answer_question(request.user, message, last_intent=last_intent)
    AiChatMessage.objects.create(
        user_id=request.user.id,
        role="assistant",
        content=result["answer"],
        metadata={
            "intent": result.get("intent"),
            "table": result.get("table"),
            "links": result.get("links", []),
            "as_of": result.get("as_of"),
        },
    )
    return Response(result)


@api_view(["GET", "DELETE"])
@permission_classes([IsAuthenticated])
def ai_history(request):
    if request.method == "DELETE":
        AiChatMessage.objects.filter(user_id=request.user.id).delete()
        return Response({"ok": True})

    rows = list(
        AiChatMessage.objects.filter(user_id=request.user.id).order_by("created_at")[:50]
    )
    return Response(
        [
            {
                "id": str(r.id),
                "role": r.role,
                "content": r.content,
                "metadata": r.metadata or {},
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    )
