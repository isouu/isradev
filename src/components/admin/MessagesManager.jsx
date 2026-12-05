import { useEffect, useState } from "react";
import {
  FiMail,
  FiTrash2,
  FiRefreshCw,
  FiCalendar,
  FiCheckCircle,
  FiInbox,
  FiClock,
  FiCheck,
  FiX,
} from "react-icons/fi";

import { parseApiJson } from "../../lib/httpJson";

const buttonClassName =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 px-3 py-1.5 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0";

export default function MessagesManager() {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function loadMessages() {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch("/api/contact/messages");
      const parsed = await parseApiJson(res, "Could not load messages.");
      if (!parsed.ok) {
        throw new Error(parsed.error || "Could not load messages.");
      }
      if (!res.ok || !parsed.data.ok) {
        throw new Error(parsed.data.error || "Could not load messages.");
      }
      setMessages(parsed.data.messages || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load messages."
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function initialFetch() {
      try {
        const res = await fetch("/api/contact/messages");
        const parsed = await parseApiJson(res, "Failed to load messages.");
        if (!active) return;
        if (!parsed.ok || !res.ok || !parsed.data.ok) {
          setError(parsed.data?.error || parsed.error || "Failed to load messages.");
          return;
        }
        setMessages(parsed.data.messages || []);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load messages."
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void initialFetch();
    return () => {
      active = false;
    };
  }, []);

  async function handleDeleteMessage(id) {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/contact/messages/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const parsed = await parseApiJson(res, "Failed to delete message.");
      if (!parsed.ok || !res.ok || !parsed.data.ok) {
        throw new Error(
          parsed.data?.error || parsed.error || "Failed to delete message."
        );
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete message."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  function formatDate(isoString) {
    if (!isoString) return "";
    try {
      const date = new Date(isoString);
      return date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return isoString;
    }
  }

  return (
    <section aria-labelledby="messages-admin-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2
            id="messages-admin-heading"
            className="text-2xl font-semibold text-[color:var(--text-pure-white)]"
          >
            Contact Messages &amp; Inquiries
          </h2>
          <p className="text-sm text-[color:var(--text-muted-silver)]">
            All messages submitted through your portfolio contact form are safely stored here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadMessages()}
          disabled={isLoading}
          className={buttonClassName}
        >
          <FiRefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-button)] border border-rose-400/40 bg-rose-950/35 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/30 bg-[rgba(28,13,43,0.35)]"
            />
          ))}
        </div>
      ) : messages.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[color:var(--border-glass)]/45 bg-[rgba(20,5,34,0.45)] p-10 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--border-glass)]/50 bg-[var(--purple-deep-violet)]/60 text-[color:var(--glow-pale-lavender)]">
            <FiInbox className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-base font-medium text-[color:var(--text-silver-white)]">
            No messages received yet
          </p>
          <p className="mt-2 max-w-md text-center text-sm text-[color:var(--text-muted-silver)]">
            When visitors use the contact form on your portfolio, their inquiries will appear here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {messages.map((item) => (
            <article
              key={item.id}
              className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[rgba(28,13,43,0.45)] p-5 backdrop-blur-md transition-colors hover:border-[color:var(--border-glass)]/80"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-[color:var(--border-subtle-silver)]/30 pb-3">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[color:var(--text-pure-white)]">
                      {item.name}
                    </span>
                    <a
                      href={`mailto:${item.email}?subject=${encodeURIComponent(
                        `Re: ${item.subject}`
                      )}`}
                      className="inline-flex items-center gap-1 text-xs text-[color:var(--glow-pale-lavender)] hover:underline"
                    >
                      <FiMail className="h-3 w-3" aria-hidden="true" />
                      {item.email}
                    </a>
                  </div>
                  <h3 className="text-base font-medium text-[color:var(--text-silver-white)]">
                    {item.subject}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.delivered
                        ? "bg-emerald-950/50 text-emerald-300 border border-emerald-400/30"
                        : "bg-purple-950/50 text-[color:var(--glow-pale-lavender)] border border-[color:var(--border-glass)]/40"
                    }`}
                  >
                    {item.delivered ? (
                      <>
                        <FiCheckCircle className="h-3 w-3" aria-hidden="true" />
                        Delivered ({item.deliveryMethod || "Email"})
                      </>
                    ) : (
                      <>
                        <FiClock className="h-3 w-3" aria-hidden="true" />
                        Saved in Inbox
                      </>
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1 text-xs text-[color:var(--text-muted-silver)]">
                    <FiCalendar className="h-3 w-3" aria-hidden="true" />
                    {formatDate(item.createdAt)}
                  </span>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1 ml-2">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteMessage(item.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-rose-400/50 bg-rose-950/50 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-900/60"
                      >
                        <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 px-2 py-1 text-xs text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
                      >
                        <FiX className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label="Delete message"
                      className="ml-2 inline-flex min-h-[34px] items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 px-2.5 py-1 text-xs text-rose-300 hover:border-rose-400/60 hover:text-rose-200"
                    >
                      <FiTrash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-[color:var(--text-soft-silver)] bg-[rgba(8,2,15,0.45)] p-4 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/20">
                {item.message}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
