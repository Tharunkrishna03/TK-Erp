from django.urls import include, path
from rest_framework.routers import DefaultRouter
from . import views, mobile_views, internship_views, public_views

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
    # TK Employee Mobile App Endpoints
    path("attendance/check-in/", mobile_views.mobile_check_in, name="mobile-check-in"),
    path("attendance/check-out/", mobile_views.mobile_check_out, name="mobile-check-out"),
    path("attendance/my/", mobile_views.mobile_attendance_my, name="mobile-attendance-my"),
    path("tasks/my/", mobile_views.mobile_tasks_my, name="mobile-tasks-my"),
    path("tasks/<uuid:pk>/status/", mobile_views.mobile_task_status, name="mobile-task-status"),
    path("leaves/my/", mobile_views.mobile_leaves_my, name="mobile-leaves-my"),
    path("leaves/apply/", mobile_views.mobile_leave_apply, name="mobile-leave-apply"),
    path("leaves/<uuid:pk>/cancel/", mobile_views.mobile_leave_cancel, name="mobile-leave-cancel"),
    path("leaves/balance/", mobile_views.mobile_leave_balance, name="mobile-leave-balance"),
    path("company-holidays/", mobile_views.mobile_company_holidays, name="mobile-company-holidays"),
    path("notifications/<uuid:pk>/read/", mobile_views.mobile_notification_read, name="mobile-notification-read"),
    path("devices/register/", mobile_views.mobile_register_device, name="mobile-register-device"),
    # Public Corporate Website Intake & CMS Endpoints
    path("public/website-content/", public_views.public_website_content, name="public-website-content"),
    path("public/internship-programs/", public_views.public_internship_programs, name="public-internship-programs"),
    path("public/leads/", public_views.public_lead_submit, name="public-lead-submit"),
    path("public/internship-apply/", public_views.public_internship_apply, name="public-internship-apply"),
    # Internship Management Endpoints
    path("internships/programs/", internship_views.internship_programs_list, name="internship-programs"),
    path("internships/applications/", internship_views.internship_applications_list, name="internship-applications"),
    path("internships/me/", internship_views.intern_dashboard_me, name="intern-dashboard-me"),
    path("", include(router.urls)),
]
