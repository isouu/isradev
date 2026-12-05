import type { IncomingMessage, ServerResponse } from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import nodemailer from "nodemailer";
import emailjs, { EmailJSResponseStatus } from "@emailjs/nodejs";

export const RECIPIENT_EMAIL =
  process.env.CONTACT_TO_EMAIL || "lamoudiisra@gmail.com";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

export interface StoredMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  delivered: boolean;
  deliveryMethod?: string;
  deliveryError?: string;
}

export interface ContactPayload {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
  website?: unknown;
}

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

const messagesFile = path.join(os.tmpdir(), "isradev-data", "messages.json");
let memoryMessages: StoredMessage[] = [];

export function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: Record<string, unknown>
) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

export function getClientIp(req: ApiRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function checkRateLimit(req: ApiRequest): boolean {
  const ip = getClientIp(req);
  const now = Date.now();
  const bucket = rateLimitBuckets.get(ip);

  if (!bucket || now > bucket.resetAt) {
    rateLimitBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (bucket.count >= RATE_LIMIT_MAX) {
    return false;
  }

  bucket.count += 1;
  return true;
}

export async function parseRequestBody(req: ApiRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === "string") {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const str = req.body.toString("utf-8").trim();
      return str ? JSON.parse(str) : {};
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function validateContactPayload(body: ContactPayload) {
  const name =
    typeof body.name === "string" ? sanitizeHeaderValue(body.name) : "";
  const email =
    typeof body.email === "string" ? sanitizeHeaderValue(body.email) : "";
  const subject =
    typeof body.subject === "string" ? sanitizeHeaderValue(body.subject) : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!name || name.length > 120) {
    return { error: "Please enter a valid name (up to 120 characters)." };
  }
  if (!email || email.length > 200 || !EMAIL_REGEX.test(email)) {
    return { error: "Please enter a valid email address." };
  }
  if (!subject || subject.length > 200) {
    return { error: "Please enter a subject (up to 200 characters)." };
  }
  if (!message || message.length > 5000) {
    return { error: "Please enter a message (up to 5000 characters)." };
  }

  return { data: { name, email, subject, message } };
}

export function getPublicEmailJsConfig() {
  const serviceId = (
    process.env.EMAILJS_SERVICE_ID ||
    process.env.VITE_EMAILJS_SERVICE_ID ||
    ""
  ).trim();
  const templateId = (
    process.env.EMAILJS_TEMPLATE_ID ||
    process.env.VITE_EMAILJS_TEMPLATE_ID ||
    ""
  ).trim();
  const publicKey = (
    process.env.EMAILJS_PUBLIC_KEY ||
    process.env.VITE_EMAILJS_PUBLIC_KEY ||
    ""
  ).trim();

  if (!serviceId || !templateId || !publicKey) {
    return null;
  }

  return {
    serviceId,
    templateId,
    publicKey,
    toEmail: RECIPIENT_EMAIL,
  };
}

export function logContactDeliveryError(error: unknown) {
  if (error instanceof EmailJSResponseStatus) {
    const secrets = [
      process.env.EMAILJS_PUBLIC_KEY,
      process.env.EMAILJS_PRIVATE_KEY,
      process.env.VITE_EMAILJS_PUBLIC_KEY,
      process.env.VITE_EMAILJS_PRIVATE_KEY,
    ].filter((value): value is string => Boolean(value));
    const message = secrets.reduce(
      (text, secret) => text.split(secret).join("[redacted]"),
      error.text
    );
    if (error.status === 403) {
      console.warn(
        "EmailJS server-side API disabled (HTTP 403); delegating delivery to browser fallback."
      );
      return;
    }
    console.error(
      `EmailJS delivery failed (HTTP ${error.status}): ${message.slice(0, 500)}`
    );
    return;
  }

  console.error(
    "Failed to send contact email:",
    error instanceof Error ? error.message : "Unknown email delivery error."
  );
}

export async function sendViaEmailJs(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const serviceId = (
    process.env.EMAILJS_SERVICE_ID ||
    process.env.VITE_EMAILJS_SERVICE_ID ||
    ""
  ).trim();
  const templateId = (
    process.env.EMAILJS_TEMPLATE_ID ||
    process.env.VITE_EMAILJS_TEMPLATE_ID ||
    ""
  ).trim();
  const publicKey = (
    process.env.EMAILJS_PUBLIC_KEY ||
    process.env.VITE_EMAILJS_PUBLIC_KEY ||
    ""
  ).trim();
  const privateKey = (
    process.env.EMAILJS_PRIVATE_KEY ||
    process.env.VITE_EMAILJS_PRIVATE_KEY ||
    ""
  ).trim();

  if (!serviceId || !templateId || !publicKey) {
    return false;
  }

  const authOptions = privateKey ? { publicKey, privateKey } : { publicKey };

  await emailjs.send(
    serviceId,
    templateId,
    {
      name: params.name,
      from_name: params.name,
      email: params.email,
      from_email: params.email,
      reply_to: params.email,
      subject: params.subject,
      title: params.subject,
      message: params.message,
      to_email: RECIPIENT_EMAIL,
    },
    authOptions
  );

  return true;
}

export async function sendViaResend(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return false;
  }

  const fromAddress =
    (process.env.RESEND_FROM_EMAIL || "").trim() ||
    "IsraDev Portfolio <onboarding@resend.dev>";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [RECIPIENT_EMAIL],
      reply_to: params.email,
      subject: `[IsraDev Portfolio] ${params.subject}`,
      text: [
        `New contact form message from ${params.name} (${params.email})`,
        "",
        `Subject: ${params.subject}`,
        "",
        params.message,
      ].join("\n"),
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "Unknown Resend error");
    throw new Error(`Email delivery failed (${response.status}): ${errText}`);
  }

  return true;
}

export async function sendViaSmtp(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  if (!user || !pass) {
    return false;
  }

  const host = (process.env.SMTP_HOST || "").trim() || "smtp.gmail.com";
  const port = Number((process.env.SMTP_PORT || "").trim()) || 465;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"${params.name} via IsraDev" <${user}>`,
    to: RECIPIENT_EMAIL,
    replyTo: params.email,
    subject: `[IsraDev Portfolio] ${params.subject}`,
    text: [
      `New contact form message from ${params.name} (${params.email})`,
      "",
      `Subject: ${params.subject}`,
      "",
      params.message,
    ].join("\n"),
  });

  return true;
}

function getSupabaseRestConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();
  return { url, serviceKey, anonKey };
}

async function saveMessageToSupabase(msg: StoredMessage): Promise<boolean> {
  const { url, serviceKey, anonKey } = getSupabaseRestConfig();
  const apiKey = serviceKey || anonKey;
  if (!url || !apiKey) return false;

  try {
    const res = await fetch(`${url}/rest/v1/contact_messages`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id: msg.id,
        name: msg.name,
        email: msg.email,
        subject: msg.subject,
        message: msg.message,
        delivered: msg.delivered,
        delivery_method: msg.deliveryMethod || "none",
        delivery_error: msg.deliveryError || null,
        created_at: msg.createdAt,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn(
        `Supabase contact_messages insert failed (${res.status}):`,
        errBody.slice(0, 200)
      );
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Supabase contact_messages insert error:", err);
    return false;
  }
}

async function getMessagesFromSupabase(): Promise<StoredMessage[]> {
  const { url, serviceKey } = getSupabaseRestConfig();
  if (!url || !serviceKey) return [];

  try {
    const res = await fetch(
      `${url}/rest/v1/contact_messages?select=id,name,email,subject,message,delivered,delivery_method,delivery_error,created_at&order=created_at.desc&limit=500`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      id: string;
      name: string;
      email: string;
      subject: string;
      message: string;
      delivered: boolean;
      delivery_method?: string;
      delivery_error?: string | null;
      created_at: string;
    }>;
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      subject: row.subject,
      message: row.message,
      createdAt: row.created_at,
      delivered: Boolean(row.delivered),
      deliveryMethod: row.delivery_method || "none",
      deliveryError: row.delivery_error || undefined,
    }));
  } catch {
    return [];
  }
}

export async function saveMessage(
  data: { name: string; email: string; subject: string; message: string },
  delivered: boolean,
  deliveryMethod?: string,
  deliveryError?: string
): Promise<{ saved: StoredMessage; savedToSupabase: boolean }> {
  const newMsg: StoredMessage = {
    id: crypto.randomUUID(),
    name: data.name,
    email: data.email,
    subject: data.subject,
    message: data.message,
    createdAt: new Date().toISOString(),
    delivered,
    deliveryMethod,
    deliveryError,
  };

  memoryMessages.unshift(newMsg);
  if (memoryMessages.length > 500) {
    memoryMessages = memoryMessages.slice(0, 500);
  }

  try {
    const dir = path.dirname(messagesFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let list: StoredMessage[] = [];
    if (fs.existsSync(messagesFile)) {
      try {
        const raw = await fsPromises.readFile(messagesFile, "utf-8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
    }
    list.unshift(newMsg);
    if (list.length > 500) {
      list = list.slice(0, 500);
    }
    await fsPromises.writeFile(
      messagesFile,
      JSON.stringify(list, null, 2),
      "utf-8"
    );
  } catch (err) {
    console.error("Failed to persist contact message to /tmp:", err);
  }

  const savedToSupabase = await saveMessageToSupabase(newMsg);

  return { saved: newMsg, savedToSupabase };
}

export async function getStoredMessages(): Promise<StoredMessage[]> {
  let localMessages: StoredMessage[] = memoryMessages;
  try {
    if (fs.existsSync(messagesFile)) {
      const raw = await fsPromises.readFile(messagesFile, "utf-8");
      const list = JSON.parse(raw);
      if (Array.isArray(list)) localMessages = list;
    }
  } catch (err) {
    console.error("Failed to read stored messages:", err);
  }

  const supabaseMessages = await getMessagesFromSupabase();
  if (supabaseMessages.length === 0) {
    return localMessages;
  }

  const byId = new Map<string, StoredMessage>();
  for (const item of [...supabaseMessages, ...localMessages]) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function markMessageDelivered(
  id: string,
  deliveryMethod: string
): Promise<boolean> {
  let updated = false;
  memoryMessages = memoryMessages.map((m) =>
    m.id === id
      ? { ...m, delivered: true, deliveryMethod, deliveryError: undefined }
      : m
  );

  try {
    if (fs.existsSync(messagesFile)) {
      const raw = await fsPromises.readFile(messagesFile, "utf-8");
      const list: StoredMessage[] = JSON.parse(raw);
      if (Array.isArray(list)) {
        const index = list.findIndex((m) => m.id === id);
        if (index !== -1) {
          list[index] = {
            ...list[index],
            delivered: true,
            deliveryMethod,
            deliveryError: undefined,
          };
          await fsPromises.writeFile(
            messagesFile,
            JSON.stringify(list, null, 2),
            "utf-8"
          );
          updated = true;
        }
      }
    }
  } catch (err) {
    console.error("Failed to update stored message status:", err);
  }

  const { url, serviceKey } = getSupabaseRestConfig();
  if (url && serviceKey) {
    try {
      const res = await fetch(
        `${url}/rest/v1/contact_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            delivered: true,
            delivery_method: deliveryMethod,
            delivery_error: null,
          }),
        }
      );
      if (res.ok) updated = true;
    } catch {
      // Ignore Supabase update fallback failure
    }
  }

  return updated;
}

export async function deleteStoredMessage(id: string): Promise<boolean> {
  let deleted = false;
  memoryMessages = memoryMessages.filter((m) => m.id !== id);

  try {
    if (fs.existsSync(messagesFile)) {
      const raw = await fsPromises.readFile(messagesFile, "utf-8");
      const list: StoredMessage[] = JSON.parse(raw);
      if (Array.isArray(list)) {
        const filtered = list.filter((m) => m.id !== id);
        await fsPromises.writeFile(
          messagesFile,
          JSON.stringify(filtered, null, 2),
          "utf-8"
        );
        deleted = true;
      }
    }
  } catch (err) {
    console.error("Failed to delete stored message:", err);
  }

  const { url, serviceKey } = getSupabaseRestConfig();
  if (url && serviceKey) {
    try {
      const res = await fetch(
        `${url}/rest/v1/contact_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        }
      );
      if (res.ok) deleted = true;
    } catch {
      // Ignore Supabase delete fallback failure
    }
  }

  return deleted;
}
