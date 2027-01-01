from django.db.models import Sum
from django.utils import timezone
from rest_framework import permissions, viewsets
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


# ---------------------------------------------------------------------------
# Strict Server-Side RBAC Permission Classes (Django bypasses Supabase RLS)
# ---------------------------------------------------------------------------
def _has_any_role(user, allowed: tuple[str, ...]) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return any(user.has_role(r) for r in allowed)


ADMIN_ROLES = ("super_admin", "admin")
HR_ADMIN_ROLES = ("super_admin", "admin", "hr_manager")
MANAGER_ROLES = ("super_admin", "admin", "hr_manager", "sales_manager", "project_manager")
SALES_ROLES = ("super_admin", "admin", "sales_manager", "bde")
FINANCE_ROLES = ("super_admin", "admin", "sales_manager")
PROJECT_WRITE_ROLES = ("super_admin", "admin", "project_manager")


class IsAdminOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return _has_any_role(request.user, ADMIN_ROLES)


class IsHrOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return _has_any_role(request.user, HR_ADMIN_ROLES)


class IsSalesOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return _has_any_role(request.user, SALES_ROLES)


class IsFinanceOrAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return _has_any_role(request.user, FINANCE_ROLES)


class IsProjectWriterOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return _has_any_role(request.user, PROJECT_WRITE_ROLES)


class IsHrAdminWriteOrOwnRead(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return _has_any_role(request.user, HR_ADMIN_ROLES)


class IsManagerWriteOrOwnRead(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return _has_any_role(request.user, MANAGER_ROLES)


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
def dashboard_stats(request):
    user = request.user
    today = timezone.localdate()
    can_see_finance = _has_any_role(user, FINANCE_ROLES)
    can_see_sales = _has_any_role(user, SALES_ROLES)
    can_see_hr = _has_any_role(user, HR_ADMIN_ROLES)

    data = {
        "pending_tasks": ProjectTask.objects.filter(assigned_to_id=user.id).exclude(status="Completed").count()
        if not _has_any_role(user, PROJECT_WRITE_ROLES)
        else ProjectTask.objects.exclude(status="Completed").count(),
    }

    if can_see_sales:
        leads_qs = Lead.objects.filter(is_deleted=False)
        quotes_qs = Quotation.objects.all()
        data.update({
            "total_leads": leads_qs.count(),
            "new_leads": leads_qs.filter(status="New").count(),
            "no_website_leads": leads_qs.filter(website_status="No Website").count(),
            "interested_leads": leads_qs.filter(status="Interested").count(),
            "upcoming_meetings": Meeting.objects.filter(meeting_date__gte=today).count(),
            "quotations_sent": quotes_qs.filter(status__in=["Sent to Client", "Viewed"]).count(),
            "quotations_approved": quotes_qs.filter(status__in=["Approved Internally", "Accepted"]).count(),
        })

    if _has_any_role(user, ("super_admin", "admin", "project_manager", "sales_manager")):
        projects_qs = Project.objects.all()
        data.update({
            "projects_running": projects_qs.exclude(status__in=["Completed", "Cancelled"]).count(),
            "projects_completed": projects_qs.filter(status="Completed").count(),
        })

    if can_see_finance:
        pay_agg = Payment.objects.aggregate(
            revenue=Sum("amount_received"),
            pending=Sum("balance_amount"),
        )
        data.update({
            "total_revenue": float(pay_agg["revenue"] or 0),
            "pending_payments": float(pay_agg["pending"] or 0),
        })

    if can_see_hr:
        data.update({
            "total_employees": Employee.objects.count(),
            "present_today": Attendance.objects.filter(
                attendance_date=today, status__in=["Present", "Work From Home"]
            ).count(),
        })

    return Response(data)


class LeadViewSet(viewsets.ModelViewSet):
    permission_classes = [IsSalesOrAdmin]
    serializer_class = LeadSerializer

    def get_queryset(self):
        qs = Lead.objects.filter(is_deleted=False).order_by("-created_at")
        if _has_any_role(self.request.user, ("super_admin", "admin", "sales_manager")):
            return qs
        return qs.filter(assigned_to_id=self.request.user.id)


class FollowupViewSet(viewsets.ModelViewSet):
    permission_classes = [IsSalesOrAdmin]
    serializer_class = FollowupSerializer

    def get_queryset(self):
        qs = Followup.objects.select_related("lead").order_by("followup_date")
        if _has_any_role(self.request.user, ("super_admin", "admin", "sales_manager")):
            return qs
        return qs.filter(assigned_to_id=self.request.user.id)


class MeetingViewSet(viewsets.ModelViewSet):
    permission_classes = [IsSalesOrAdmin]
    serializer_class = MeetingSerializer

    def get_queryset(self):
        qs = Meeting.objects.select_related("lead").order_by("-meeting_date")
        if _has_any_role(self.request.user, ("super_admin", "admin", "sales_manager")):
            return qs
        return qs.filter(assigned_to_id=self.request.user.id)


class ClientViewSet(viewsets.ModelViewSet):
    permission_classes = [IsSalesOrAdmin]
    serializer_class = ClientSerializer
    queryset = Client.objects.all().order_by("-created_at")


class QuotationViewSet(viewsets.ModelViewSet):
    permission_classes = [IsSalesOrAdmin]
    serializer_class = QuotationSerializer
    queryset = Quotation.objects.all().order_by("-created_at")


class ProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [IsProjectWriterOrReadOnly]
    serializer_class = ProjectSerializer

    def get_queryset(self):
        qs = Project.objects.select_related("client").order_by("-created_at")
        if _has_any_role(self.request.user, ("super_admin", "admin", "project_manager", "sales_manager")):
            return qs
        return qs.filter(tasks__assigned_to_id=self.request.user.id).distinct()


class ProjectMilestoneViewSet(viewsets.ModelViewSet):
    permission_classes = [IsProjectWriterOrReadOnly]
    serializer_class = ProjectMilestoneSerializer

    def get_queryset(self):
        qs = ProjectMilestone.objects.select_related("project").order_by("sequence_order")
        if _has_any_role(self.request.user, ("super_admin", "admin", "project_manager", "sales_manager")):
            return qs
        return qs.filter(project__tasks__assigned_to_id=self.request.user.id).distinct()


class ProjectTaskViewSet(viewsets.ModelViewSet):
    permission_classes = [IsProjectWriterOrReadOnly]
    serializer_class = ProjectTaskSerializer

    def get_queryset(self):
        qs = ProjectTask.objects.select_related("project").order_by("-created_at")
        if _has_any_role(self.request.user, PROJECT_WRITE_ROLES):
            return qs
        return qs.filter(assigned_to_id=self.request.user.id)


class PaymentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsFinanceOrAdmin]
    serializer_class = PaymentSerializer
    queryset = Payment.objects.select_related("client", "project").order_by("-payment_date")


class EmployeeViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHrAdminWriteOrOwnRead]
    serializer_class = EmployeeSerializer

    def get_queryset(self):
        if _has_any_role(self.request.user, HR_ADMIN_ROLES):
            return Employee.objects.all().order_by("-created_at")
        return Employee.objects.filter(profile_id=self.request.user.id).order_by("-created_at")


class AttendanceViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHrAdminWriteOrOwnRead]
    serializer_class = AttendanceSerializer

    def get_queryset(self):
        qs = Attendance.objects.select_related("user").order_by("-attendance_date")
        if _has_any_role(self.request.user, HR_ADMIN_ROLES):
            return qs
        return qs.filter(user_id=self.request.user.id)


class LeaveRequestViewSet(viewsets.ModelViewSet):
    permission_classes = [IsManagerWriteOrOwnRead]
    serializer_class = LeaveRequestSerializer

    def get_queryset(self):
        qs = LeaveRequest.objects.select_related("user").order_by("-created_at")
        if _has_any_role(self.request.user, MANAGER_ROLES):
            return qs
        return qs.filter(user_id=self.request.user.id)


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user_id=self.request.user.id).order_by("-created_at")


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdminOnly]
    serializer_class = ActivityLogSerializer
    queryset = ActivityLog.objects.all().order_by("-created_at")


class RoleViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsHrOrAdmin]
    serializer_class = RoleSerializer
    queryset = Role.objects.all().order_by("name")


class CompanySettingsViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOnly]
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
