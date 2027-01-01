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
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const ALLOWED_DELIVERY_METHODS = new Set([
  "none",
  "EmailJS",
  "Resend",
  "SMTP",
]);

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

const MAX_RATE_LIMIT_BUCKETS = 1000;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

const messagesFile = path.join(os.tmpdir(), "isradev-data", "messages.json");
let memoryMessages: StoredMessage[] = [];

export function applySecurityHeaders(
  res: ApiResponse,
  options?: { noStore?: boolean }
) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  );
  if (options?.noStore) {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Pragma", "no-cache");
  }
}

export function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: Record<string, unknown>,
  options?: { noStore?: boolean }
) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  applySecurityHeaders(res, options);
  res.end(JSON.stringify(payload));
}

function getHeaderString(req: ApiRequest, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw) && raw[0]) return raw[0].trim();
  return "";
}

export function getClientIp(req: ApiRequest): string {
  // Prefer platform-set headers over spoofable leftmost x-forwarded-for
  const realIp = getHeaderString(req, "x-real-ip");
  if (realIp) return realIp;

  const cfIp = getHeaderString(req, "cf-connecting-ip");
  if (cfIp) return cfIp;

  const vercelForwarded = getHeaderString(req, "x-vercel-forwarded-for");
  if (vercelForwarded) {
    const parts = vercelForwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  const forwarded = getHeaderString(req, "x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    // Use rightmost entry appended by the nearest reverse proxy
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return req.socket?.remoteAddress || "unknown";
}

function hashRateLimitKey(scope: string, ip: string): string {
  const salt = (process.env.RATE_LIMIT_SALT || process.env.CONTACT_SIGNING_SECRET || "isradev-rl-v1").trim();
  const digest = crypto
    .createHash("sha256")
    .update(`${salt}:${scope}:${ip}`)
    .digest("hex")
    .slice(0, 32);
  return `${scope}:${digest}`;
}

function checkMemoryRateLimit(
  key: string,
  windowMs: number,
  maxRequests: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateLimitBuckets.size > MAX_RATE_LIMIT_BUCKETS) {
    for (const [k, v] of rateLimitBuckets.entries()) {
      if (now > v.resetAt) rateLimitBuckets.delete(k);
    }
    if (rateLimitBuckets.size > MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = rateLimitBuckets.keys().next().value;
      if (oldestKey) rateLimitBuckets.delete(oldestKey);
    }
  }

  const bucket = rateLimitBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkDistributedRateLimit(
  req: ApiRequest,
  scope: string,
  windowSeconds: number,
  maxRequests: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const key = hashRateLimitKey(scope, getClientIp(req));
  const { url, serviceKey } = getSupabaseRestConfig();

  if (url && serviceKey) {
    try {
      const res = await fetch(`${url}/rest/v1/rpc/check_rate_limit`, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_key: key,
          p_window_seconds: windowSeconds,
          p_max_requests: maxRequests,
        }),
      });
      if (res.ok) {
        const result = (await res.json()) as unknown;
        if (typeof result === "boolean") {
          return {
            allowed: result,
            retryAfterSec: result ? 0 : windowSeconds,
          };
        }
      }
    } catch {
      // Fall back to bounded in-memory limiter if RPC is unavailable
    }
  }

  return checkMemoryRateLimit(key, windowSeconds * 1000, maxRequests);
}

export async function verifyAdminRequest(
  req: ApiRequest
): Promise<
  { ok: true; userId: string } | { ok: false; status: number; error: string }
> {
  const authHeader = getHeaderString(req, "authorization");
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  const token = match ? match[1].trim() : "";

  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required.",
    };
  }

  const { url, anonKey } = getSupabaseRestConfig();
  if (!url || !anonKey) {
    return {
      ok: false,
      status: 503,
      error: "Authentication service is not configured.",
    };
  }

  try {
    const userRes = await fetch(`${url}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or expired session.",
      };
    }

    const userData = (await userRes.json()) as { id?: unknown };
    if (!userData || typeof userData.id !== "string" || !userData.id) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or expired session.",
      };
    }

    const adminRes = await fetch(`${url}/rest/v1/rpc/is_project_admin`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });

    if (adminRes.status === 401 || adminRes.status === 403) {
      return {
        ok: false,
        status: 403,
        error: "Administrator access required.",
      };
    }

    if (!adminRes.ok) {
      return {
        ok: false,
        status: 503,
        error: "Unable to verify administrator privileges.",
      };
    }

    const isAdmin = (await adminRes.json()) as unknown;
    if (isAdmin !== true) {
      return {
        ok: false,
        status: 403,
        error: "Administrator access required.",
      };
    }

    return { ok: true, userId: userData.id };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Unable to verify authentication right now.",
    };
  }
}

function getDeliverySigningSecret(): string {
  return (
    process.env.CONTACT_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.EMAILJS_PRIVATE_KEY ||
    ""
  ).trim();
}

export function createDeliveryReceiptToken(
  messageId: string,
  ttlSeconds = 600
): string | null {
  const secret = getDeliverySigningSecret();
  if (!secret || !UUID_REGEX.test(messageId)) {
    return null;
  }
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${messageId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`delivery-receipt:${payload}`)
    .digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyDeliveryReceiptToken(
  messageId: string,
  token: string
): boolean {
  const secret = getDeliverySigningSecret();
  if (!secret || !UUID_REGEX.test(messageId) || typeof token !== "string") {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  if (!/^\d+$/.test(expStr) || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`delivery-receipt:${messageId}.${expStr}`)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function isValidUuid(id: unknown): id is string {
  return typeof id === "string" && UUID_REGEX.test(id);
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
  let total = 0;
  const maxBytes = 32 * 1024;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("Request body too large.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sanitizeHeaderValue(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? " " : value[i];
  }
  return out.replace(/\s+/g, " ").trim();
}

function sanitizeSmtpDisplayName(value: string): string {
  return sanitizeHeaderValue(value)
    .replace(/["\\<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Visitor";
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
    if (error.status === 403) {
      console.warn(
        "EmailJS server-side API disabled (HTTP 403); delegating delivery to browser fallback."
      );
      return;
    }
    console.error(`EmailJS delivery failed (HTTP ${error.status}).`);
    return;
  }

  console.error(
    "Failed to send contact email:",
    error instanceof Error ? error.name : "UnknownError"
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
      subject: `[IsraDev Portfolio] ${sanitizeHeaderValue(params.subject)}`,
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
    throw new Error(`Resend HTTP ${response.status}`);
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
  const safeDisplayName = sanitizeSmtpDisplayName(params.name);
  const safeSubject = sanitizeHeaderValue(params.subject);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"${safeDisplayName} via IsraDev" <${user}>`,
    to: RECIPIENT_EMAIL,
    replyTo: sanitizeHeaderValue(params.email),
    subject: `[IsraDev Portfolio] ${safeSubject}`,
    text: [
      `New contact form message from ${safeDisplayName} (${sanitizeHeaderValue(params.email)})`,
      "",
      `Subject: ${safeSubject}`,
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

  // Anon inserts must only send user-supplied columns to satisfy hardened RLS
  const body = serviceKey
    ? {
        id: msg.id,
        name: msg.name,
        email: msg.email,
        subject: msg.subject,
        message: msg.message,
        delivered: msg.delivered,
        delivery_method: msg.deliveryMethod || "none",
        delivery_error: msg.deliveryError || null,
        created_at: msg.createdAt,
      }
    : {
        name: msg.name,
        email: msg.email,
        subject: msg.subject,
        message: msg.message,
      };

  try {
    const res = await fetch(`${url}/rest/v1/contact_messages`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      console.warn(`Supabase contact_messages insert failed (HTTP ${res.status}).`);
      return false;
    }
    return true;
  } catch {
    console.warn("Supabase contact_messages insert error.");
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
  } catch {
    console.error("Failed to persist contact message to /tmp.");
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
  } catch {
    console.error("Failed to read stored messages.");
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
  const safeMethod = ALLOWED_DELIVERY_METHODS.has(deliveryMethod)
    ? deliveryMethod
    : "EmailJS";
  let updated = false;
  memoryMessages = memoryMessages.map((m) =>
    m.id === id
      ? {
          ...m,
          delivered: true,
          deliveryMethod: safeMethod,
          deliveryError: undefined,
        }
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
            deliveryMethod: safeMethod,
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
  } catch {
    console.error("Failed to update stored message status.");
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
            delivery_method: safeMethod,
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
        if (filtered.length !== list.length) {
          await fsPromises.writeFile(
            messagesFile,
            JSON.stringify(filtered, null, 2),
            "utf-8"
          );
          deleted = true;
        }
      }
    }
  } catch {
    console.error("Failed to delete stored message.");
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
