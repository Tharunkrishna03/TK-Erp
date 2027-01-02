"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Send,
  Sparkles,
  Trash2,
  X,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";

interface AiTable {
  headers: string[];
  rows: string[][];
}

interface AiLink {
  label: string;
  href: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  table?: AiTable | null;
  links?: AiLink[];
  as_of?: string;
}

const SUGGESTIONS = [
  "Give me today's daily update",
  "Give me this month's business summary",
  "Show website inquiries and CMS status",
  "Give me the internship summary",
  "Which follow-ups are overdue?",
  "How many active projects do we have?",
  "What is our total revenue?",
  "Who is present today?",
];

function renderBoldText(text: string) {
  return text.split("\n").map((line, i) => (
    <p key={i} className={i > 0 ? "mt-1" : ""}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={j} className="font-bold">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={j}>{part}</React.Fragment>
        )
      )}
    </p>
  ));
}

export function TkAiAssistant() {
  const { userId, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Ctrl+K Command Center shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const loadHistory = useCallback(async () => {
    if (!userId || historyLoaded) return;
    try {
      const r = await fetch("/api/ai/history/");
      if (!r.ok) return;
      const data = (await r.json()) as {
        id: string;
        role: "user" | "assistant";
        content: string;
        metadata?: { table?: AiTable; links?: AiLink[]; as_of?: string };
      }[];
      setMessages(
        data.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          table: m.metadata?.table ?? null,
          links: m.metadata?.links ?? [],
          as_of: m.metadata?.as_of,
        }))
      );
    } catch {
      // Keep clean state
    } finally {
      setHistoryLoaded(true);
    }
  }, [userId, historyLoaded]);

  useEffect(() => {
    if (open) loadHistory();
  }, [open, loadHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (!userId || !profile?.is_active) return null;

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    const tempId = `u-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, role: "user", content: text }]);
    if (!textOverride) setInput("");
    setLoading(true);
    try {
      const r = await fetch("/api/ai/chat/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const res = (await r.json()) as {
        answer?: string;
        error?: string;
        table?: AiTable | null;
        links?: AiLink[];
        as_of?: string;
      };
      if (!r.ok || !res.answer) {
        throw new Error(res.error || "Unable to fetch AI response.");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.answer!,
          table: res.table ?? null,
          links: res.links ?? [],
          as_of: res.as_of,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? `Could not reach TK AI Assistant backend: ${err.message}`
              : "Unable to connect to the Django backend.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = async () => {
    try {
      await fetch("/api/ai/history/", { method: "DELETE" });
    } catch {}
    setMessages([]);
  };

  const copyMessage = (msg: ChatMessage) => {
    navigator.clipboard.writeText(msg.content).then(() => {
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    });
  };

  return (
    <>
      {/* Floating AI Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="TK AI Assistant (Ctrl+K)"
          aria-label="Open TK AI Assistant"
          className="no-print fixed bottom-5 right-5 z-40 flex h-13 w-13 items-center justify-center rounded-[18px] bg-[#FA4548] text-white shadow-[0_10px_28px_rgba(250,69,72,0.35)] transition-transform hover:scale-105 active:scale-95"
        >
          <Sparkles className="h-6 w-6" />
        </button>
      )}

      {/* Expandable / Full-screen Chat Panel */}
      {open && (
        <div
          className={
            fullscreen
              ? "no-print fixed inset-0 z-50 flex flex-col bg-[#E5EBED] dark:bg-[#161817]"
              : "no-print fixed inset-0 z-50 flex flex-col bg-[#E5EBED] sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:w-[420px] sm:rounded-[28px] sm:border sm:border-[#E3E5E4] sm:shadow-2xl dark:bg-[#161817] dark:sm:border-[#323734]"
          }
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#E3E5E4] bg-white px-4 py-3.5 sm:rounded-t-[28px] dark:border-[#323734] dark:bg-[#1f2220]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#FA4548] text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#29291F] dark:text-white">TK AI Assistant</p>
                <p className="text-[10px] font-medium text-[#777873]">Live ERP data · Ctrl+K</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={clearHistory}
                title="Clear conversation"
                className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#777873] hover:bg-[#EDEDEA] hover:text-[#E45A5A] dark:hover:bg-[#282c2a]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreen((v) => !v)}
                title={fullscreen ? "Exit full screen" : "Full screen"}
                className="hidden h-8 w-8 items-center justify-center rounded-[10px] text-[#777873] hover:bg-[#EDEDEA] sm:flex dark:hover:bg-[#282c2a]"
              >
                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Assistant"
                className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#EDEDEA] text-[#29291F] hover:bg-[#e1e1dd] dark:bg-[#282c2a] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="modal-scroll flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && !loading && (
              <div className="space-y-3 py-4">
                <div className="rounded-[20px] border border-[#E3E5E4] bg-white p-4 text-xs text-[#777873] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#b0b3ae]">
                  <p className="font-bold text-[#29291F] dark:text-white">Ask about your live ERP data</p>
                  <p className="mt-1">Read-only, RBAC-protected insights pulled directly from Supabase PostgreSQL.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="rounded-full border border-[#E3E5E4] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#29291F] hover:border-[#FA4548] hover:text-[#FA4548] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={
                    msg.role === "user"
                      ? "max-w-[85%] rounded-[18px] rounded-br-[6px] bg-[#FA4548] px-3.5 py-2.5 text-xs font-medium text-white"
                      : "max-w-[95%] space-y-2.5 rounded-[18px] rounded-bl-[6px] border border-[#E3E5E4] bg-white p-3.5 text-xs text-[#29291F] dark:border-[#323734] dark:bg-[#1f2220] dark:text-[#f1f3f2]"
                  }
                >
                  <div>{renderBoldText(msg.content)}</div>

                  {msg.table && msg.table.rows.length > 0 && (
                    <div className="overflow-x-auto rounded-[12px] border border-[#E3E5E4] dark:border-[#323734]">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#EDEDEA]/70 text-[#777873] dark:bg-[#282c2a]">
                          <tr>
                            {msg.table.headers.map((h) => (
                              <th key={h} className="whitespace-nowrap px-2.5 py-1.5 font-bold">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E5E4] dark:divide-[#323734]">
                          {msg.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="whitespace-nowrap px-2.5 py-1.5">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {msg.role === "assistant" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {msg.links?.map((lk) => (
                          <Link
                            key={lk.href}
                            href={lk.href}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 rounded-[8px] bg-[#EDEDEA] px-2 py-1 text-[10px] font-semibold text-[#29291F] hover:bg-[#e1e1dd] dark:bg-[#282c2a] dark:text-white"
                          >
                            {lk.label} <ExternalLink className="h-2.5 w-2.5" />
                          </Link>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyMessage(msg)}
                        title="Copy answer"
                        className="text-[#A0A19D] hover:text-[#29291F]"
                      >
                        {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-[#399B72]" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-[18px] border border-[#E3E5E4] bg-white px-4 py-3 text-xs text-[#777873] dark:border-[#323734] dark:bg-[#1f2220]">
                  Analyzing live ERP records...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex shrink-0 items-center gap-2 border-t border-[#E3E5E4] bg-white p-3 sm:rounded-b-[28px] dark:border-[#323734] dark:bg-[#1f2220]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about leads, projects, revenue..."
              className="h-10 flex-1 rounded-[14px] border border-[#E3E5E4] bg-[#E5EBED]/40 px-3.5 text-xs text-[#29291F] placeholder:text-[#A0A19D] focus:border-[#FA4548] focus:outline-none dark:border-[#323734] dark:bg-[#161817] dark:text-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#FA4548] text-white hover:bg-[#e5393c] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
