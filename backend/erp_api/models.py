import uuid
from django.db import models


class Profile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.TextField(unique=True)
    full_name = models.TextField(default="")
    phone = models.TextField(null=True, blank=True)
    avatar_url = models.TextField(null=True, blank=True)
    designation = models.TextField(null=True, blank=True)
    department = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=False)
    onboarding_completed = models.BooleanField(default=False)
    last_login_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "profiles"


class Role(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.TextField(unique=True)
    name = models.TextField()
    description = models.TextField(null=True, blank=True)
    is_system = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "roles"


class UserRole(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, on_delete=models.CASCADE, db_column="user_id")
    role = models.ForeignKey(Role, on_delete=models.CASCADE, db_column="role_id")
    assigned_by = models.UUIDField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = False
        db_table = "user_roles"


class Employee(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    profile = models.OneToOneField(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="profile_id")
    employee_code = models.TextField(unique=True, blank=True)
    full_name = models.TextField()
    email = models.TextField(unique=True)
    mobile = models.TextField(null=True, blank=True)
    designation = models.TextField(null=True, blank=True)
    department = models.TextField(null=True, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    employment_status = models.TextField(default="active")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "employees"


class Lead(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    lead_code = models.TextField(unique=True, blank=True)
    business_name = models.TextField()
    contact_person = models.TextField(null=True, blank=True)
    mobile = models.TextField(null=True, blank=True)
    whatsapp = models.TextField(null=True, blank=True)
    email = models.TextField(null=True, blank=True)
    business_category = models.TextField(null=True, blank=True)
    location = models.TextField(null=True, blank=True)
    city = models.TextField(null=True, blank=True)
    state = models.TextField(null=True, blank=True)
    country = models.TextField(null=True, blank=True, default="India")
    google_maps_url = models.TextField(null=True, blank=True)
    instagram_url = models.TextField(null=True, blank=True)
    facebook_url = models.TextField(null=True, blank=True)
    existing_website_url = models.TextField(null=True, blank=True)
    business_description = models.TextField(null=True, blank=True)
    lead_source = models.TextField(null=True, blank=True)
    additional_notes = models.TextField(null=True, blank=True)
    website_status = models.TextField(default="No Website")
    priority = models.TextField(default="Medium")
    status = models.TextField(default="New")
    assigned_to = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="assigned_to", related_name="assigned_leads")
    created_by = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="created_by", related_name="created_leads")
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "leads"


class Followup(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, db_column="lead_id", related_name="followups")
    assigned_to = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="assigned_to")
    followup_date = models.DateField()
    followup_time = models.TimeField(null=True, blank=True)
    contact_method = models.TextField(default="Phone")
    purpose = models.TextField(null=True, blank=True)
    discussion_notes = models.TextField(null=True, blank=True)
    outcome = models.TextField(null=True, blank=True)
    next_followup_date = models.DateField(null=True, blank=True)
    status = models.TextField(default="Pending")
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "followups"


class Meeting(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.SET_NULL, db_column="lead_id")
    business_name = models.TextField()
    contact_person = models.TextField(null=True, blank=True)
    title = models.TextField()
    meeting_type = models.TextField(default="Online Meeting")
    meeting_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField(null=True, blank=True)
    location = models.TextField(null=True, blank=True)
    meeting_link = models.TextField(null=True, blank=True)
    assigned_to = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="assigned_to")
    agenda = models.TextField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    outcome = models.TextField(null=True, blank=True)
    status = models.TextField(default="Scheduled")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "meetings"


class Client(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client_code = models.TextField(unique=True, blank=True)
    lead = models.OneToOneField(Lead, null=True, blank=True, on_delete=models.SET_NULL, db_column="lead_id")
    business_name = models.TextField()
    contact_person = models.TextField(null=True, blank=True)
    mobile = models.TextField(null=True, blank=True)
    whatsapp = models.TextField(null=True, blank=True)
    email = models.TextField(null=True, blank=True)
    address = models.TextField(null=True, blank=True)
    city = models.TextField(null=True, blank=True)
    state = models.TextField(null=True, blank=True)
    business_category = models.TextField(null=True, blank=True)
    gst_number = models.TextField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "clients"


class Quotation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    quotation_number = models.TextField(unique=True, blank=True)
    version = models.IntegerField(default=1)
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.SET_NULL, db_column="lead_id")
    client = models.ForeignKey(Client, null=True, blank=True, on_delete=models.SET_NULL, db_column="client_id")
    quotation_date = models.DateField()
    valid_until = models.DateField(null=True, blank=True)
    client_business_name = models.TextField()
    contact_person = models.TextField(null=True, blank=True)
    client_address = models.TextField(null=True, blank=True)
    client_email = models.TextField(null=True, blank=True)
    client_mobile = models.TextField(null=True, blank=True)
    scope_of_work = models.TextField(null=True, blank=True)
    delivery_timeline = models.TextField(null=True, blank=True)
    payment_terms = models.TextField(null=True, blank=True)
    terms_and_conditions = models.TextField(null=True, blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    currency = models.TextField(default="INR")
    status = models.TextField(default="Draft")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "quotations"


class Project(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project_code = models.TextField(unique=True, blank=True)
    name = models.TextField()
    client = models.ForeignKey(Client, on_delete=models.RESTRICT, db_column="client_id")
    quotation = models.OneToOneField(Quotation, null=True, blank=True, on_delete=models.SET_NULL, db_column="quotation_id")
    project_type = models.TextField(null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    scope_of_work = models.TextField(null=True, blank=True)
    budget = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    start_date = models.DateField(null=True, blank=True)
    expected_delivery_date = models.DateField(null=True, blank=True)
    actual_completion_date = models.DateField(null=True, blank=True)
    project_manager = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="project_manager_id")
    priority = models.TextField(default="Medium")
    status = models.TextField(default="Not Started")
    progress_percentage = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "projects"


class ProjectMilestone(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, db_column="project_id", related_name="milestones")
    title = models.TextField()
    sequence_order = models.IntegerField(default=0)
    due_date = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    status = models.TextField(default="Pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "project_milestones"


class ProjectTask(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, db_column="project_id", related_name="tasks")
    milestone = models.ForeignKey(ProjectMilestone, null=True, blank=True, on_delete=models.SET_NULL, db_column="milestone_id")
    title = models.TextField()
    description = models.TextField(null=True, blank=True)
    assigned_to = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="assigned_to")
    priority = models.TextField(default="Medium")
    start_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    status = models.TextField(default="To Do")
    progress_percentage = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "project_tasks"


class Payment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.TextField(unique=True, blank=True)
    project = models.ForeignKey(Project, on_delete=models.RESTRICT, db_column="project_id")
    client = models.ForeignKey(Client, on_delete=models.RESTRICT, db_column="client_id")
    payment_stage = models.TextField(default="Advance Payment")
    total_project_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    amount_received = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    balance_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_date = models.DateField()
    payment_method = models.TextField(default="UPI")
    transaction_reference = models.TextField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    status = models.TextField(default="Pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "payments"


class Attendance(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, on_delete=models.CASCADE, db_column="user_id")
    attendance_date = models.DateField()
    check_in_at = models.DateTimeField(null=True, blank=True)
    check_out_at = models.DateTimeField(null=True, blank=True)
    break_minutes = models.IntegerField(default=0)
    working_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    status = models.TextField(default="Present")
    notes = models.TextField(null=True, blank=True)
    is_late = models.BooleanField(default=False)
    is_early_checkout = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "attendance"


class LeaveRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, on_delete=models.CASCADE, db_column="user_id")
    leave_type = models.TextField(default="Casual Leave")
    start_date = models.DateField()
    end_date = models.DateField()
    days_count = models.DecimalField(max_digits=4, decimal_places=1, default=1)
    reason = models.TextField()
    status = models.TextField(default="Pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "leave_requests"


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, on_delete=models.CASCADE, db_column="user_id")
    title = models.TextField()
    message = models.TextField()
    category = models.TextField(default="general")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = False
        db_table = "notifications"


class ActivityLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, db_column="user_id")
    action = models.TextField()
    module = models.TextField()
    record_id = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = False
        db_table = "activity_logs"


class CompanySettings(models.Model):
    id = models.IntegerField(primary_key=True, default=1)
    company_name = models.TextField(default="TK Web Development Services")
    address = models.TextField(null=True, blank=True)
    phone = models.TextField(null=True, blank=True)
    email = models.TextField(null=True, blank=True)
    website = models.TextField(null=True, blank=True)
    gst_number = models.TextField(null=True, blank=True)
    default_tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18)
    currency = models.TextField(default="INR")
    work_start_time = models.TimeField()
    work_end_time = models.TimeField()
    late_grace_minutes = models.IntegerField(default=15)

    class Meta:
        managed = False
        db_table = "company_settings"


class AiChatMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Profile, on_delete=models.CASCADE, db_column="user_id")
    role = models.TextField()
    content = models.TextField()
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = False
        db_table = "ai_chat_messages"
