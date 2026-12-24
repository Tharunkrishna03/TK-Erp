"use client";

import React, { useEffect } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Button (Coral Red #FA4548 + 14px Radius + Mobile Touch Targets)            */
/* -------------------------------------------------------------------------- */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "xs" | "sm" | "md" | "lg";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  isLoading,
  leftIcon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "bg-[#FA4548] text-white hover:bg-[#e5393c] active:scale-[0.98] shadow-[0_6px_16px_rgba(250,69,72,0.22)]",
    secondary:
      "bg-[#29291F] text-white hover:bg-[#3a3a2d] active:scale-[0.98] dark:bg-[#EDEDEA] dark:text-[#29291F]",
    outline:
      "border border-[#E3E5E4] bg-white text-[#29291F] hover:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2] dark:hover:bg-[#282c2a]",
    danger:
      "bg-[#E45A5A] text-white hover:bg-[#d14848] active:scale-[0.98]",
    ghost:
      "bg-transparent text-[#777873] hover:bg-[#EDEDEA] hover:text-[#29291F] dark:text-[#b0b3ae] dark:hover:bg-[#282c2a] dark:hover:text-white",
  };
  const sizes = {
    xs: "px-3 py-2 text-xs font-semibold gap-1.5 rounded-[10px] min-h-[34px]",
    sm: "px-3.5 py-2.5 text-xs font-semibold gap-1.5 rounded-[14px] min-h-[40px]",
    md: "px-4.5 py-2.5 text-sm font-semibold gap-2 rounded-[14px] min-h-[44px]",
    lg: "px-6 py-3 text-sm font-semibold gap-2 rounded-[14px] min-h-[48px]",
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        "inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FA4548]/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : leftIcon}
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Inputs (14px Radius + Mobile-Friendly 44px Height)                         */
/* -------------------------------------------------------------------------- */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, className, id, ...props }: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, "-") : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
          {label}
          {props.required && <span className="ml-0.5 text-[#FA4548]">*</span>}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          "min-h-[44px] w-full rounded-[14px] border border-[#E3E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#29291F] placeholder:text-[#A0A19D] transition-all focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 disabled:bg-[#EDEDEA] dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2]",
          error && "border-[#E45A5A] focus:border-[#E45A5A]",
          className
        )}
        {...props}
      />
      {error && <p className="text-xs font-medium text-[#E45A5A]">{error}</p>}
      {hint && !error && <p className="text-[11px] text-[#777873]">{hint}</p>}
    </div>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className, id, ...props }: TextareaProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, "-") : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
          {label}
          {props.required && <span className="ml-0.5 text-[#FA4548]">*</span>}
        </label>
      )}
      <textarea
        id={inputId}
        className={cn(
          "w-full rounded-[14px] border border-[#E3E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#29291F] placeholder:text-[#A0A19D] transition-all focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2]",
          error && "border-[#E45A5A]",
          className
        )}
        {...props}
      />
      {error && <p className="text-xs font-medium text-[#E45A5A]">{error}</p>}
    </div>
  );
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: { label: string; value: string }[];
  placeholder?: string;
}

export function Select({ label, options, placeholder, className, id, ...props }: SelectProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, "-") : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#29291F] dark:text-[#f1f3f2]">
          {label}
          {props.required && <span className="ml-0.5 text-[#FA4548]">*</span>}
        </label>
      )}
      <select
        id={inputId}
        className={cn(
          "min-h-[44px] w-full rounded-[14px] border border-[#E3E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#29291F] transition-all focus:border-[#FA4548] focus:outline-none focus:ring-2 focus:ring-[#FA4548]/15 dark:border-[#323734] dark:bg-[#161817] dark:text-[#f1f3f2]",
          className
        )}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cards (22px Radius, Clean Minimal White Panels)                            */
/* -------------------------------------------------------------------------- */
export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("erp-card p-5 sm:p-6", className)}>{children}</div>;
}

export function KPICard({
  title,
  value,
  subtitle,
  icon,
  highlight = false,
  className,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  highlight?: boolean;
  tone?: string;
  accent?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[22px] border p-5 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between h-full",
        highlight
          ? "bg-[#FA4548] text-white border-[#FA4548] shadow-[0_10px_28px_rgba(250,69,72,0.22)]"
          : "bg-[#FFFFFF] text-[#29291F] border-[#E3E5E4] shadow-[0_6px_24px_rgba(41,41,31,0.045)] dark:bg-[#1f2220] dark:text-[#f1f3f2] dark:border-[#323734]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            "text-xs font-semibold tracking-wide",
            highlight ? "text-white/85" : "text-[#777873] dark:text-[#b0b3ae]"
          )}
        >
          {title}
        </p>
        <div
          className={cn(
            "shrink-0 rounded-[12px] p-2.5",
            highlight
              ? "bg-white/20 text-white"
              : "bg-[#EDEDEA] text-[#29291F] dark:bg-[#282c2a] dark:text-[#f1f3f2]"
          )}
        >
          {icon}
        </div>
      </div>
      <div className="mt-4">
        <p className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-none">{value}</p>
        {subtitle && (
          <p
            className={cn(
              "mt-2 text-xs font-medium",
              highlight ? "text-white/80" : "text-[#A0A19D]"
            )}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Badges (Strict Palette: #399B72, #E9A23B, #E45A5A, #FA4548, #EDEDEA)       */
/* -------------------------------------------------------------------------- */
export function Badge({
  children,
  variant = "neutral",
  className,
}: {
  children: React.ReactNode;
  variant?: "neutral" | "primary" | "success" | "warning" | "error";
  className?: string;
}) {
  const styles = {
    neutral: "bg-[#EDEDEA] text-[#29291F] dark:bg-[#282c2a] dark:text-[#f1f3f2]",
    primary: "bg-[#FA4548]/12 text-[#d63033] dark:text-[#ff787a]",
    success: "bg-[#399B72]/12 text-[#267353] dark:text-[#6fd1a6]",
    warning: "bg-[#E9A23B]/15 text-[#9c6313] dark:text-[#f2bc6b]",
    error: "bg-[#E45A5A]/12 text-[#b83636] dark:text-[#f08b8b]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[10px] px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let variant: "neutral" | "primary" | "success" | "warning" | "error" = "neutral";
  if (["completed", "converted", "approved", "accepted", "paid", "present", "active"].includes(s))
    variant = "success";
  else if (["no website", "high", "overdue", "rejected", "cancelled", "absent", "blocked"].includes(s))
    variant = "error";
  else if (["pending", "pending approval", "medium", "follow-up required", "revisions", "partially paid", "half day", "on hold", "need more information", "website needs redesign"].includes(s))
    variant = "warning";
  else if (["interested", "meeting scheduled", "scheduled", "confirmed", "in progress", "development", "testing", "proposal sent", "sent to client"].includes(s))
    variant = "primary";
  return <Badge variant={variant}>{status}</Badge>;
}

/* -------------------------------------------------------------------------- */
/* Responsive Modal / Full-Screen Sheet on Mobile                             */
/* -------------------------------------------------------------------------- */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  size = "lg",
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const sizes = {
    sm: "sm:max-w-md",
    md: "sm:max-w-lg",
    lg: "sm:max-w-2xl",
    xl: "sm:max-w-4xl",
    "2xl": "sm:max-w-6xl",
  };
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-[#29291F]/45 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className={cn(
          "flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-[#E3E5E4] bg-white shadow-2xl sm:rounded-[28px] dark:border-[#323734] dark:bg-[#1f2220]",
          sizes[size]
        )}
      >
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-[#E3E5E4] bg-white px-5 py-4 sm:px-6 dark:border-[#323734] dark:bg-[#1f2220]">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#29291F] dark:text-[#f1f3f2]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#EDEDEA] text-[#29291F] hover:bg-[#e1e1dd] dark:bg-[#282c2a] dark:text-[#f1f3f2]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="modal-scroll flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */
export function PageHeader({
  title,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="no-print flex flex-col gap-3 rounded-[22px] border border-[#E3E5E4] bg-white px-5 py-4 shadow-[0_4px_18px_rgba(41,41,31,0.035)] sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-[#323734] dark:bg-[#1f2220]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="h-7 w-1.5 shrink-0 rounded-full bg-[#FA4548]" aria-hidden="true" />
        <h1 className="truncate text-xl font-extrabold tracking-tight text-[#29291F] sm:text-2xl dark:text-[#f1f3f2]">
          {title}
        </h1>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="erp-card flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 rounded-[18px] bg-[#EDEDEA] p-4 text-[#FA4548] dark:bg-[#282c2a]">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#29291F] dark:text-[#f1f3f2]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#777873] dark:text-[#b0b3ae]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm font-medium text-[#777873]">
      <Loader2 className="h-5 w-5 animate-spin text-[#FA4548]" />
      <span>{label}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Confirm / Delete Dialog                                                    */
/* -------------------------------------------------------------------------- */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  variant = "danger",
  isLoading = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  isLoading?: boolean;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-[#29291F]/50 p-4 backdrop-blur-xs">
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-md rounded-[28px] border border-[#E3E5E4] bg-white p-6 shadow-2xl dark:border-[#323734] dark:bg-[#1f2220]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#29291F] dark:text-[#f1f3f2]">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#777873] dark:text-[#b0b3ae]">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#EDEDEA] text-[#29291F] hover:bg-[#e1e1dd] dark:bg-[#282c2a] dark:text-[#f1f3f2]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            size="sm"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
