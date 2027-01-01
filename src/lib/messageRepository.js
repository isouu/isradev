import { parseApiJson } from "./httpJson";
import { supabase } from "./supabaseClient";

const SEEN_MESSAGES_STORAGE_KEY = "isradev_seen_message_ids";

export function getSeenMessageIds() {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_MESSAGES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function markMessageIdsAsSeen(ids) {
  if (typeof window === "undefined") return new Set();
  const next = getSeenMessageIds();
  for (const id of ids) {
    if (typeof id === "string" && id) {
      next.add(id);
    }
  }
  const list = Array.from(next).slice(-1000);
  try {
    window.localStorage.setItem(SEEN_MESSAGES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
  return new Set(list);
}

function isMissingTableError(error) {
  if (!error) return false;
  const code = error.code || "";
  const message = (error.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("could not find the table")
  );
}

export function mapMessageRow(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    subject: row.subject,
    message: row.message,
    delivered: Boolean(row.delivered),
    deliveryMethod: row.delivery_method || "none",
    deliveryError: row.delivery_error || undefined,
    createdAt: row.created_at,
  };
}

export async function getAdminAuthHeaders() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return null;
    return { Authorization: `Bearer ${token}` };
  } catch {
    return null;
  }
}

export async function insertContactMessageToSupabase(payload) {
  if (!supabase) return false;
  try {
    // Send only user-supplied fields to comply with hardened RLS INSERT policy
    const row = {
      name: payload.name,
      email: payload.email,
      subject: payload.subject,
      message: payload.message,
    };

    const { error } = await supabase.from("contact_messages").insert(row);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("Supabase contact_messages insert warning:", error.message);
      }
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Supabase contact_messages insert error:", err);
    return false;
  }
}

export async function listContactMessagesFromSupabase() {
  if (!supabase) {
    return { supported: false, messages: [] };
  }

  try {
    const { data, error } = await supabase
      .from("contact_messages")
      .select(
        "id,name,email,subject,message,delivered,delivery_method,delivery_error,created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      if (isMissingTableError(error)) {
        return { supported: false, messages: [] };
      }
      console.warn("Supabase contact_messages select warning:", error.message);
      return { supported: false, messages: [], error: error.message };
    }

    return {
      supported: true,
      messages: Array.isArray(data) ? data.map(mapMessageRow) : [],
    };
  } catch (err) {
    console.warn("Supabase contact_messages list error:", err);
    return { supported: false, messages: [] };
  }
}

export async function fetchCombinedMessages() {
  const authHeaders = await getAdminAuthHeaders();
  const apiPromise = authHeaders
    ? fetch("/api/contact/messages", { headers: authHeaders })
        .then(async (res) => {
          const parsed = await parseApiJson(res, "Could not load messages.");
          if (!parsed.ok || !res.ok || !parsed.data.ok) {
            return {
              ok: false,
              messages: [],
              error: parsed.data?.error || parsed.error,
            };
          }
          return { ok: true, messages: parsed.data.messages || [] };
        })
        .catch((err) => ({
          ok: false,
          messages: [],
          error: err instanceof Error ? err.message : "Could not load messages.",
        }))
    : Promise.resolve({
        ok: false,
        messages: [],
        error: "Authentication required.",
      });

  const [supabaseRes, apiRes] = await Promise.all([
    listContactMessagesFromSupabase(),
    apiPromise,
  ]);

  if (!supabaseRes.supported && !apiRes.ok) {
    throw new Error(apiRes.error || "Could not load messages.");
  }

  const byId = new Map();
  for (const item of [...(supabaseRes.messages || []), ...(apiRes.messages || [])]) {
    if (!item || !item.id) continue;
    const existing = byId.get(item.id);
    if (!existing || (!existing.delivered && item.delivered)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function markContactMessageDeliveredInSupabase(
  id,
  deliveryMethod = "EmailJS"
) {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase
      .from("contact_messages")
      .update({
        delivered: true,
        delivery_method: deliveryMethod,
        delivery_error: null,
      })
      .eq("id", id);

    if (error && !isMissingTableError(error)) {
      console.warn("Supabase contact_messages update warning:", error.message);
      return false;
    }
    return !error;
  } catch {
    return false;
  }
}

export async function deleteContactMessageFromSupabase(id) {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase
      .from("contact_messages")
      .delete()
      .eq("id", id);

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("Supabase contact_messages delete warning:", error.message);
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
