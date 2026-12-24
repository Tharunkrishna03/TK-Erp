import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const schema = z.object({
  user_id: z.string().uuid(),
  password: z.string().min(8, "Password must be at least 8 characters."),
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

    const { data: callerRoles } = await serverSupabase
      .from("user_roles")
      .select("role:roles(slug)")
      .eq("user_id", caller.id);

    const isAllowed = (callerRoles ?? []).some(
      (row: { role?: { slug?: string } | { slug?: string }[] | null }) => {
        const r = Array.isArray(row.role) ? row.role[0] : row.role;
        return r?.slug === "super_admin" || r?.slug === "admin";
      }
    );

    if (!isAllowed) {
      return NextResponse.json(
        { error: "Forbidden: admin role required." },
        { status: 403 }
      );
    }

    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload." },
        { status: 400 }
      );
    }

    const adminSupabase = createAdminSupabaseClient();
    if (!adminSupabase) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server." },
        { status: 503 }
      );
    }

    const { error } = await adminSupabase.auth.admin.updateUserById(
      parsed.data.user_id,
      { password: parsed.data.password }
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await adminSupabase.from("activity_logs").insert({
      user_id: caller.id,
      action: "set_employee_password",
      module: "employees",
      record_id: parsed.data.user_id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error." },
      { status: 500 }
    );
  }
}
