"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Input } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return;
    setIsLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (resetError) {
        setError(resetError.message);
        return;
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reset link.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="erp-bg-pattern flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-white/60 bg-white/85 p-8 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/85">
        {sent ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Check your email</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              We sent a password reset link to <strong>{email}</strong>.
            </p>
            <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
              <ArrowLeft className="h-4 w-4" /> Back to Sign In
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h1 className="text-xl font-extrabold text-[#14213D] dark:text-white">Reset Password</h1>
              <p className="mt-1 text-sm text-slate-500">Enter your work email and we will send a recovery link.</p>
            </div>
            {error && (
              <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@agency.com"
              />
              <Button type="submit" className="w-full" isLoading={isLoading} leftIcon={<Mail className="h-4 w-4" />}>
                Send Reset Link
              </Button>
            </form>
            <Link href="/login" className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
