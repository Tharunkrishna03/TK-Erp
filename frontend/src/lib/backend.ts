import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export const BACKEND_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

async function getSupabaseAccessToken(): Promise<string | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return null;
  const now = Date.now();
  if (cachedToken && tokenExpiresAt > now) return cachedToken;

  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session?.access_token) {
    cachedToken = null;
    tokenExpiresAt = 0;
    return null;
  }
  cachedToken = session.access_token;
  tokenExpiresAt = session.expires_at ? session.expires_at * 1000 - 30_000 : now + 30_000;
  return cachedToken;
}

export async function backendFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = await getSupabaseAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const res = await fetch(`${BACKEND_API_URL}${normalizedPath}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Backend error ${res.status}: ${res.statusText}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function checkBackendHealth(): Promise<{ status: string; service?: string }> {
  return backendFetch<{ status: string; service?: string }>("/api/health/");
}

export async function fetchBackendMe() {
  return backendFetch<{ profile: Record<string, unknown>; roles: string[] }>("/api/auth/me/");
}

export async function fetchBackendDashboard() {
  return backendFetch<Record<string, number>>("/api/dashboard/");
}

export const backendApi = {
  leads: () => backendFetch("/api/leads/"),
  followups: () => backendFetch("/api/followups/"),
  meetings: () => backendFetch("/api/meetings/"),
  clients: () => backendFetch("/api/clients/"),
  quotations: () => backendFetch("/api/quotations/"),
  projects: () => backendFetch("/api/projects/"),
  milestones: () => backendFetch("/api/milestones/"),
  tasks: () => backendFetch("/api/tasks/"),
  payments: () => backendFetch("/api/payments/"),
  employees: () => backendFetch("/api/employees/"),
  attendance: () => backendFetch("/api/attendance/"),
  leaves: () => backendFetch("/api/leaves/"),
  notifications: () => backendFetch("/api/notifications/"),
  activityLogs: () => backendFetch("/api/activity-logs/"),
  roles: () => backendFetch("/api/roles/"),
  settings: () => backendFetch("/api/settings/"),
};
