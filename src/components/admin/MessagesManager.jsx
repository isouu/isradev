import { useEffect, useRef, useState } from "react";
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
  FiCornerUpLeft,
} from "react-icons/fi";

import { parseApiJson } from "../../lib/httpJson";
import {
  deleteContactMessageFromSupabase,
  fetchCombinedMessages,
  getAdminAuthHeaders,
  getSeenMessageIds,
  markMessageIdsAsSeen,
} from "../../lib/messageRepository";
import { supabase } from "../../lib/supabaseClient";

const SAFE_MAILTO_EMAIL_REGEX = /^[^\s@?&#\r\n]+@[^\s@?&#\r\n]+\.[^\s@?&#\r\n]+$/;

function buildSafeMailtoHref(email, subject) {
  const safeEmail =
    typeof email === "string" && SAFE_MAILTO_EMAIL_REGEX.test(email.trim())
      ? email.trim()
      : "";
  if (!safeEmail) return "#";
  return `mailto:${safeEmail}?subject=${encodeURIComponent(`Re: ${subject || ""}`)}`;
}

const buttonClassName =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3.5 py-1.5 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0";

export default function MessagesManager({
  externalMessages,
  seenIds: externalSeenIds,
  onMessagesUpdate,
  onMarkSeen,
  onMarkAllRead,
}) {
  const [internalMessages, setInternalMessages] = useState([]);
  const [internalSeenIds, setInternalSeenIds] = useState(() => getSeenMessageIds());
  const [isLoading, setIsLoading] = useState(
    !Array.isArray(externalMessages)
  );
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const onMessagesUpdateRef = useRef(onMessagesUpdate);
  useEffect(() => {
    onMessagesUpdateRef.current = onMessagesUpdate;
  }, [onMessagesUpdate]);

  const messages = Array.isArray(externalMessages)
    ? externalMessages
    : internalMessages;
  const seenIds = externalSeenIds || internalSeenIds;
  const newCount = messages.filter((item) => !seenIds.has(item.id)).length;

  function syncMessages(nextList) {
    if (typeof onMessagesUpdateRef.current === "function") {
      onMessagesUpdateRef.current(nextList);
    } else {
      setInternalMessages(nextList);
    }
  }

  function handleMarkOneSeen(id) {
    if (typeof onMarkSeen === "function") {
      onMarkSeen([id]);
    } else {
      setInternalSeenIds(markMessageIdsAsSeen([id]));
    }
  }

  function handleMarkAllSeen() {
    const ids = messages.map((m) => m.id).filter(Boolean);
    if (ids.length === 0) return;
    if (typeof onMarkAllRead === "function") {
      onMarkAllRead(ids);
    } else if (typeof onMarkSeen === "function") {
      onMarkSeen(ids);
    } else {
      setInternalSeenIds(markMessageIdsAsSeen(ids));
    }
  }

  async function loadMessages() {
    setIsLoading(true);
    setError("");
    try {
      const combined = await fetchCombinedMessages();
      syncMessages(combined);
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
        const combined = await fetchCombinedMessages();
        if (active) {
          if (typeof onMessagesUpdateRef.current === "function") {
            onMessagesUpdateRef.current(combined);
          } else {
            setInternalMessages(combined);
          }
          setError("");
        }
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

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const channel = supabase
      .channel("admin-contact-messages-manager")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contact_messages" },
        () => {
          void initialFetch();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  async function handleDeleteMessage(id) {
    setIsDeleting(true);
    setError("");
    try {
      const authHeaders = await getAdminAuthHeaders();
      const apiDeletePromise = authHeaders
        ? fetch(`/api/contact/messages/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: authHeaders,
          })
            .then(async (res) => {
              const parsed = await parseApiJson(res, "Failed to delete message.");
              return {
                ok: parsed.ok && res.ok && Boolean(parsed.data?.ok),
                error: parsed.data?.error || parsed.error,
              };
            })
            .catch((err) => ({
              ok: false,
              error: err instanceof Error ? err.message : "Failed to delete message.",
            }))
        : Promise.resolve({
            ok: false,
            error: "Authentication required.",
          });

      const [supabaseDeleted, apiResult] = await Promise.all([
        deleteContactMessageFromSupabase(id),
        apiDeletePromise,
      ]);

      if (!supabaseDeleted && !apiResult.ok) {
        throw new Error(apiResult.error || "Failed to delete message.");
      }

      syncMessages(messages.filter((m) => m.id !== id));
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="messages-admin-heading"
              className="text-2xl font-semibold text-[color:var(--text-pure-white)]"
            >
              Contact Messages &amp; Inquiries
            </h2>
            {newCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--glow-soft-violet)]/45 bg-[var(--surface-pill-hover)] px-2.5 py-0.5 text-xs font-semibold text-[color:var(--glow-pale-lavender)]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {newCount} new
              </span>
            )}
          </div>
          <p className="text-sm text-[color:var(--text-muted-silver)]">
            All messages submitted through your portfolio contact form are stored here ({messages.length} total).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {newCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllSeen}
              className={buttonClassName}
            >
              <FiCheckCircle className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              Mark all as read
            </button>
          )}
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
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-button)] border border-rose-500/40 dark:border-rose-400/40 bg-rose-500/10 dark:bg-rose-950/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/35 bg-[var(--surface-card)]"
            />
          ))}
        </div>
      ) : messages.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[color:var(--border-glass)]/50 bg-[var(--surface-card)] p-10 text-center shadow-[var(--shadow-card)]">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--border-glass)]/50 bg-[var(--surface-pill)] text-[color:var(--glow-pale-lavender)]">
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
          {messages.map((item) => {
            const isNew = !seenIds.has(item.id);
            const initial = (item.name || "?").trim().charAt(0).toUpperCase();
            return (
              <article
                key={item.id}
                className={`flex flex-col gap-4 rounded-[var(--radius-card)] border p-5 sm:p-6 backdrop-blur-md transition-all shadow-[var(--shadow-card)] ${
                  isNew
                    ? "border-[color:var(--glow-soft-violet)]/70 bg-[var(--surface-card-strong)] ring-1 ring-[color:var(--glow-soft-violet)]/25"
                    : "border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] hover:border-[color:var(--border-glass)]/80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[color:var(--border-subtle-silver)]/30 pb-3.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--border-glass)]/50 bg-[var(--surface-pill)] text-sm font-semibold text-[color:var(--glow-pale-lavender)]"
                    >
                      {initial}
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[color:var(--text-pure-white)]">
                          {item.name}
                        </span>
                        {isNew && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/40 dark:border-indigo-400/40 bg-indigo-500/15 dark:bg-indigo-950/55 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 dark:bg-indigo-300" />
                            New
                          </span>
                        )}
                        <a
                          href={buildSafeMailtoHref(item.email, item.subject)}
                          className="inline-flex items-center gap-1 text-xs text-[color:var(--glow-pale-lavender)] hover:underline truncate"
                        >
                          <FiMail className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {item.email}
                        </a>
                      </div>
                      <h3 className="text-base font-medium text-[color:var(--text-silver-white)]">
                        {item.subject}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                        item.delivered
                          ? "bg-emerald-500/12 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 dark:border-emerald-400/30"
                          : "bg-[var(--surface-pill)] text-[color:var(--glow-pale-lavender)] border-[color:var(--border-glass)]/45"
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

                    {isNew && (
                      <button
                        type="button"
                        onClick={() => handleMarkOneSeen(item.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-2.5 py-1 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)]"
                      >
                        <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark read
                      </button>
                    )}

                    <a
                      href={buildSafeMailtoHref(item.email, item.subject)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-2.5 py-1 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)]"
                    >
                      <FiCornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Reply
                    </a>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteMessage(item.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-rose-500/50 dark:border-rose-400/50 bg-rose-500/15 dark:bg-rose-950/50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-500/25 dark:hover:bg-rose-900/60"
                        >
                          <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-2 py-1 text-xs text-[color:var(--text-soft-silver)] hover:text-[color:var(--text-pure-white)]"
                        >
                          <FiX className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Delete message"
                        className="inline-flex min-h-[34px] items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/55 bg-[var(--surface-control)] px-2.5 py-1 text-xs text-rose-600 dark:text-rose-300 hover:border-rose-500/60 dark:hover:border-rose-400/60"
                      >
                        <FiTrash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-sm leading-relaxed text-[color:var(--text-soft-silver)] bg-[var(--surface-input)] p-4 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/30">
                  {item.message}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
