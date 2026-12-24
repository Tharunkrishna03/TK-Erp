"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, Eye, EyeOff, ArrowRight, ShieldCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!isSupabaseConfigured()) {
      setError("Supabase environment variables are not configured.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      showToast("Welcome back", "Signed in successfully.", "success");
      const next = searchParams.get("next") || "/dashboard";
      router.push(next.startsWith("/") ? next : "/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#E5EBED] p-4 dark:bg-[#161817]">
      <div className="w-full max-w-md rounded-[28px] border border-[#E3E5E4] bg-white p-7 shadow-[0_16px_48px_rgba(41,41,31,0.08)] sm:p-9 dark:border-[#323734] dark:bg-[#1f2220]">
        <div className="mb-7 text-center">
          <img
            src="/logo.png"
            alt="TK Web Development ERP"
            className="mx-auto mb-4 h-16 w-16 rounded-[18px] bg-[#EDEDEA]/60 object-contain p-2 shadow-sm dark:bg-[#282c2a]"
          />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#29291F] dark:text-[#f1f3f2]">
            TK's ERP
          </h1>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-[14px] bg-[#E45A5A]/12 px-4 py-3 text-xs font-semibold text-[#b83636]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A19D]" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@agency.com"
                className="min-h-[46px] w-full rounded-[14px] border border-[#E3E5E4] bg-[#FFFFFF] py-2.5 pl-10 pr-4 text-sm text-[#29291F] placeholder:text-[#A0A19D] focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 dark:border-[#323734] dark:bg-[#161817] dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs font-semibold text-[#FA4548] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A0A19D]" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[46px] w-full rounded-[14px] border border-[#E3E5E4] bg-[#FFFFFF] py-2.5 pl-10 pr-11 text-sm text-[#29291F] placeholder:text-[#A0A19D] focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 dark:border-[#323734] dark:bg-[#161817] dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#A0A19D] hover:text-[#29291F]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" isLoading={isLoading}>
            Sign In <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 rounded-[14px] bg-[#EDEDEA] px-3.5 py-2.5 text-[11px] font-semibold text-[#777873] dark:bg-[#282c2a] dark:text-[#b0b3ae]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#399B72]" />
          <span>Invite-only access · Authorized by Super Admin</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#E5EBED]" />}>
      <LoginForm />
    </Suspense>
  );
}
