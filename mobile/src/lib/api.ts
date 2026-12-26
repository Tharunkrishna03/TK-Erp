import { supabase } from "./supabase";

const RAW_API_URL = (process.env.EXPO_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 15000;

function getApiBaseUrl(): string {
  if (!RAW_API_URL) {
    throw new Error("Backend API URL is not configured. Set EXPO_PUBLIC_API_URL in your build environment.");
  }
  return RAW_API_URL;
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out. Please check your internet connection and try again.");
    }
    throw new Error("Network unavailable. Unable to reach TK Infotechsoft servers.");
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  _isRetry = false
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetchWithTimeout(url, { ...options, headers });

  if (res.status === 401 && !_isRetry) {
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    if (!refreshErr && refreshed.session?.access_token) {
      return apiRequest<T>(path, options, true);
    }
    await supabase.auth.signOut();
    throw new Error("Your session has expired. Please sign in again.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message =
      (typeof body?.error === "string" && body.error) ||
      (typeof body?.detail === "string" && body.detail) ||
      (res.status >= 500
        ? "Server error occurred. Please try again later."
        : `Request failed (${res.status})`);
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}
