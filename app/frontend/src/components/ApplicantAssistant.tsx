"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  askApplicantAssistant,
  SessionEnded,
  type AssistantLink,
  type AssistantTurn,
} from "@/lib/api";
import { useEndSession } from "@/lib/useEndSession";
import { ChatIcon } from "./Icons";

type ChatMessage = AssistantTurn & {
  id: number;
  links?: AssistantLink[];
};

const QUICK_PROMPTS = [
  "Summarize my applications",
  "When is my next interview?",
  "How does withdrawing work?",
  "Review my open offer",
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 0,
  role: "assistant",
  content:
    "Hi! I'm your CareerBridge applicant assistant. Ask about your active slots, stage history, scheduled interviews, withdrawal rules, or open offers.",
};

export default function ApplicantAssistant({ token }: { token: string }) {
  const endSession = useEndSession();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [mode, setMode] = useState<"gemini" | "guided" | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nextIdRef = useRef(1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        restoreFocusRef.current = true;
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function handleClose() {
    restoreFocusRef.current = true;
    setOpen(false);
  }

  async function sendQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) {
      return;
    }
    setError("");
    const history: AssistantTurn[] = messages
      .filter((m) => m.id > 0)
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));

    const userMessage: ChatMessage = { id: nextIdRef.current++, role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setDraft("");
    setBusy(true);

    try {
      const response = await askApplicantAssistant(token, trimmed, history);
      setMode(response.mode);
      setMessages((prev) => [
        ...prev,
        {
          id: nextIdRef.current++,
          role: "assistant",
          content: response.reply,
          links: response.links,
        },
      ]);
    } catch (err) {
      if (err instanceof SessionEnded) {
        endSession();
        setError("Your session has ended. Log in again to use the assistant.");
      } else {
        setError("Unable to reach the help assistant right now. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void sendQuestion(draft);
  }

  return (
    <div className="fixed right-4 bottom-20 z-40 md:right-6 md:bottom-6">
      {!open ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          className="btn btn-neutral rounded-full px-4 shadow-lg transition-colors duration-200"
        >
          <ChatIcon className="size-4" />
          Help assistant
        </button>
      ) : (
        <div
          role="dialog"
          aria-label="Applicant help assistant"
          className="flex w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-content">
            <div className="flex items-center gap-2">
              <ChatIcon className="size-4 shrink-0" />
              <h2 className="font-display text-sm font-semibold">Applicant Assistant</h2>
              {mode && (
                <span className="rounded-full bg-primary-content/15 px-2 py-0.5 text-xs font-medium">
                  {mode === "gemini" ? "Gemini AI" : "Guided help"}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close help assistant"
              className="btn btn-ghost btn-xs text-primary-content"
            >
              Close
            </button>
          </div>

          <div className="flex max-h-80 flex-col gap-3 overflow-y-auto p-4">
            {messages.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col gap-2 ${item.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[90%] whitespace-pre-line rounded-xl px-3.5 py-2.5 text-sm ${
                    item.role === "user"
                      ? "bg-secondary text-secondary-content"
                      : "border border-base-300 border-l-4 border-l-primary bg-base-200/70 text-base-content"
                  }`}
                >
                  {item.content}
                </div>
                {item.links && item.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {item.links.map((link) => (
                      <Link
                        key={`${item.id}-${link.href}`}
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className="rounded-full border border-primary/30 bg-base-100 px-2.5 py-1 text-xs font-semibold text-primary transition-colors duration-200 hover:bg-secondary/60"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {busy && (
              <p role="status" className="text-xs text-muted">
                Thinking…
              </p>
            )}

            {error && (
              <div role="alert" className="alert alert-soft alert-error py-2 text-xs">
                <span>{error}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-base-300 bg-base-200/40 px-4 py-2.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={busy}
                onClick={() => void sendQuestion(prompt)}
                className="rounded-full border border-base-300 bg-base-100 px-2.5 py-1 text-xs font-medium text-base-content transition-colors duration-200 hover:border-primary/40 hover:bg-secondary/50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-base-300 bg-base-100 p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={1000}
              onChange={(event) => setDraft(event.target.value)}
              aria-label="Ask the applicant assistant"
              placeholder="Ask about applications, interviews, or offers…"
              className="input input-sm min-w-0 grow"
              disabled={busy}
            />
            <button
              type="submit"
              className="btn btn-neutral btn-sm shrink-0"
              disabled={busy || draft.trim().length === 0}
            >
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

