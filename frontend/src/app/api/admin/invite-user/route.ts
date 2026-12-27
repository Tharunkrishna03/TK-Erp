import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const inviteSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2),
  role_slug: z.string().min(1),
  designation: z.string().optional(),
  department: z.string().optional(),
  mobile: z.string().optional(),
  joining_date: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const serverSupabase = await createServerSupabaseClient();
    const {
      data: { user: caller },
    } = await serverSupabase.auth.getUser();
    if (!caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify caller has super_admin or admin role on the server
    const { data: callerRoles } = await serverSupabase
      .from("user_roles")
      .select("role:roles(slug)")
      .eq("user_id", caller.id);

    const isAllowed = (callerRoles ?? []).some((row: { role?: { slug?: string } | { slug?: string }[] | null }) => {
      const r = Array.isArray(row.role) ? row.role[0] : row.role;
      return r?.slug === "super_admin" || r?.slug === "admin";
    });

    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden: admin role required." }, { status: 403 });
    }

    const parsed = inviteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid employee payload.", issues: parsed.error.issues }, { status: 400 });
    }
    const body = parsed.data;

    const adminSupabase = createAdminSupabaseClient();
    if (!adminSupabase) {
      return NextResponse.json(
        {
          error:
            "SUPABASE_SECRET_KEY is not configured on the server. Add it to your server environment variables to send email invites.",
        },
        { status: 503 }
      );
    }

    const { data: roleRow, error: roleErr } = await serverSupabase
      .from("roles")
      .select("id, slug")
      .eq("slug", body.role_slug)
      .single();

    if (roleErr || !roleRow) {
      return NextResponse.json(
        {
          error: roleErr?.message
            ? `Role lookup failed (${body.role_slug}): ${roleErr.message}`
            : `Invalid role selected: ${body.role_slug}`,
        },
        { status: 400 }
      );
    }

    const reqUrl = new URL(request.url);
    const forwardedHost = request.headers.get("x-forwarded-host");
    const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
    const requestOrigin = forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : reqUrl.origin;
    const configuredUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
    const appUrl =
      configuredUrl && !configuredUrl.includes("localhost") && !configuredUrl.includes("127.0.0.1")
        ? configuredUrl
        : requestOrigin.replace(/\/+$/, "");

    const { data: inviteData, error: inviteErr } = await adminSupabase.auth.admin.inviteUserByEmail(
      body.email,
      {
        data: { full_name: body.full_name },
        redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
      }
    );

    if (inviteErr || !inviteData.user) {
      return NextResponse.json({ error: inviteErr?.message || "Failed to invite user." }, { status: 400 });
    }

    const newUserId = inviteData.user.id;

    // Set authoritative role in app_metadata (never user_metadata)
    await adminSupabase.auth.admin.updateUserById(newUserId, {
      app_metadata: { role: roleRow.slug },
    });

    // Activate profile & create employee record (require first-time onboarding)
    await adminSupabase.from("profiles").upsert({
      id: newUserId,
      email: body.email,
      full_name: body.full_name,
      phone: body.mobile || null,
      designation: body.designation || null,
      department: body.department || null,
      is_active: true,
      onboarding_completed: false,
    });

    await adminSupabase.from("user_roles").upsert({
      user_id: newUserId,
      role_id: roleRow.id,
      assigned_by: caller.id,
    });

    if (roleRow.slug !== "intern") {
      await adminSupabase.from("employees").insert({
        profile_id: newUserId,
        full_name: body.full_name,
        email: body.email,
        mobile: body.mobile || null,
        designation: body.designation || null,
        department: body.department || null,
        joining_date: body.joining_date || null,
        employment_status: "active",
        created_by: caller.id,
      });
    }

    await adminSupabase.from("activity_logs").insert({
      user_id: caller.id,
      action: "invite_employee",
      module: "employees",
      record_id: newUserId,
      new_value: { email: body.email, role: body.role_slug },
    });

    return NextResponse.json({ ok: true, user_id: newUserId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error." },
      { status: 500 }
    );
  }
}
