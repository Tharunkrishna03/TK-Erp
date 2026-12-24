"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { Button, Input } from "@/components/ui";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [approvedEmail, setApprovedEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setApprovedEmail(data.user.email);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
        return;
      }
      await supabase.auth.signOut();
      showToast("Password created!", "Please sign in with your approved email and new password.", "success");
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#E5EBED] p-4 dark:bg-[#161817]">
      <div className="w-full max-w-md rounded-[28px] border border-[#E3E5E4] bg-white p-7 shadow-[0_16px_48px_rgba(41,41,31,0.08)] sm:p-9 dark:border-[#323734] dark:bg-[#1f2220]">
        <div className="mb-6 text-center">
          <img
            src="/logo.png"
            alt="TK Infotechsoft"
            className="mx-auto mb-3 h-14 w-14 rounded-[16px] bg-[#EDEDEA]/60 object-contain p-1.5"
          />
          <h1 className="text-xl font-extrabold text-[#29291F] dark:text-[#f1f3f2]">
            Create Your Password
          </h1>
        </div>
        {error && (
          <div role="alert" className="mb-4 rounded-[14px] bg-[#E45A5A]/12 px-3.5 py-2.5 text-xs font-semibold text-[#b83636]">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {approvedEmail && (
            <Input label="Approved Email" type="email" value={approvedEmail} disabled />
          )}
          <Input
            label="Create Password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
          />
          <Input
            label="Confirm Password"
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter password"
          />
          <Button type="submit" size="lg" className="w-full" isLoading={isLoading} leftIcon={<KeyRound className="h-4 w-4" />}>
            Save Password &amp; Go to Login
          </Button>
        </form>
      </div>
    </div>
  );
}
