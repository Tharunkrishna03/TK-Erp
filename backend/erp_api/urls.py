from django.urls import include, path
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r"leads", views.LeadViewSet, basename="lead")
router.register(r"followups", views.FollowupViewSet, basename="followup")
router.register(r"meetings", views.MeetingViewSet, basename="meeting")
router.register(r"clients", views.ClientViewSet, basename="client")
router.register(r"quotations", views.QuotationViewSet, basename="quotation")
router.register(r"projects", views.ProjectViewSet, basename="project")
router.register(r"milestones", views.ProjectMilestoneViewSet, basename="milestone")
router.register(r"tasks", views.ProjectTaskViewSet, basename="task")
router.register(r"payments", views.PaymentViewSet, basename="payment")
router.register(r"employees", views.EmployeeViewSet, basename="employee")
router.register(r"attendance", views.AttendanceViewSet, basename="attendance")
router.register(r"leaves", views.LeaveRequestViewSet, basename="leave")
router.register(r"notifications", views.NotificationViewSet, basename="notification")
router.register(r"activity-logs", views.ActivityLogViewSet, basename="activity-log")
router.register(r"roles", views.RoleViewSet, basename="role")
router.register(r"settings", views.CompanySettingsViewSet, basename="setting")

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    path("auth/me/", views.auth_me, name="auth-me"),
    path("dashboard/", views.dashboard_stats, name="dashboard-stats"),
    path("ai/chat/", views.ai_chat, name="ai-chat"),
    path("ai/history/", views.ai_history, name="ai-history"),
    path("", include(router.urls)),
]
