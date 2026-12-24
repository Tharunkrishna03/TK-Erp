import { createClient } from "@/lib/supabase/client";

export async function logActivity(params: {
  action: string;
  module: string;
  record_id?: string | null;
  previous_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
}) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action: params.action,
      module: params.module,
      record_id: params.record_id ?? null,
      previous_value: params.previous_value ?? null,
      new_value: params.new_value ?? null,
    });
  } catch {
    // Non-blocking audit logging
  }
}

export async function logLeadActivity(params: {
  lead_id: string;
  activity_type: string;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.from("lead_activities").insert({
      lead_id: params.lead_id,
      user_id: user?.id ?? null,
      activity_type: params.activity_type,
      summary: params.summary,
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking
  }
}
