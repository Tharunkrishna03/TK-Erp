"use client";

import { useEffect } from "react";

const SAVE_LABEL_RE = /\b(save|update|create|submit|send|complete|onboard|schedule)\b/i;

function getSaveButtons(form: HTMLFormElement): HTMLButtonElement[] {
  return Array.from(form.querySelectorAll<HTMLButtonElement>('button[type="submit"]')).filter(
    (btn) => {
      if (btn.hasAttribute("data-allow-clean-submit")) return false;
      const text = (btn.textContent || "").trim();
      return SAVE_LABEL_RE.test(text);
    }
  );
}

function lockForm(form: HTMLFormElement) {
  if (form.hasAttribute("data-allow-clean-submit")) return;
  if (form.dataset.tkDirty === "true") return;
  form.dataset.tkDirty = "false";
  for (const btn of getSaveButtons(form)) {
    if (!btn.disabled) {
      btn.disabled = true;
      btn.dataset.tkAutoDisabled = "true";
    }
  }
}

function unlockForm(form: HTMLFormElement) {
  form.dataset.tkDirty = "true";
  for (const btn of form.querySelectorAll<HTMLButtonElement>('button[data-tk-auto-disabled="true"]')) {
    btn.disabled = false;
    delete btn.dataset.tkAutoDisabled;
  }
}

/**
 * Global guard for ERP forms: disables Save/Update/Create/Submit buttons
 * until the user edits at least one field in that form.
 */
export function FormDirtyGuard() {
  useEffect(() => {
    const initAll = () => {
      document.querySelectorAll<HTMLFormElement>("main form, .fixed form").forEach((form) => {
        if (!form.dataset.tkInit) {
          form.dataset.tkInit = "true";
          lockForm(form);
        } else if (form.dataset.tkDirty === "false") {
          lockForm(form);
        }
      });
    };

    const handleFieldEdit = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const form = target?.closest?.("form") as HTMLFormElement | null;
      if (!form) return;
      if (!form.closest("main") && !form.closest(".fixed")) return;
      unlockForm(form);
    };

    const handleReset = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      if (!form || form.tagName !== "FORM") return;
      form.dataset.tkDirty = "false";
      requestAnimationFrame(() => lockForm(form));
    };

    initAll();

    const observer = new MutationObserver(() => initAll());
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("input", handleFieldEdit, true);
    document.addEventListener("change", handleFieldEdit, true);
    document.addEventListener("reset", handleReset, true);

    return () => {
      observer.disconnect();
      document.removeEventListener("input", handleFieldEdit, true);
      document.removeEventListener("change", handleFieldEdit, true);
      document.removeEventListener("reset", handleReset, true);
    };
  }, []);

  return null;
}
