import { supabase } from "./supabaseClient";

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

export async function insertContactMessageToSupabase(payload) {
  if (!supabase) return false;
  try {
    const row = {
      name: payload.name,
      email: payload.email,
      subject: payload.subject,
      message: payload.message,
      delivered: Boolean(payload.delivered),
      delivery_method: payload.deliveryMethod || "none",
      delivery_error: payload.deliveryError || null,
    };
    if (payload.id) {
      row.id = payload.id;
    }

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
