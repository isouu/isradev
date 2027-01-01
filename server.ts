import express from "express";
import type { NextFunction, Request, Response } from "express";
import nodemailer from "nodemailer";
import emailjs, { EmailJSResponseStatus } from "@emailjs/nodejs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot =
  path.basename(__dirname) === "dist"
    ? path.resolve(__dirname, "..")
    : __dirname;

const PORT = 3000;
const HOST = "0.0.0.0";
const RECIPIENT_EMAIL = process.env.CONTACT_TO_EMAIL || "lamoudiisra@gmail.com";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_DELIVERY_METHODS = new Set(["none", "EmailJS", "Resend", "SMTP"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
]);
const ALLOWED_IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
]);
const MAX_DISTRIBUTED_RL_BUCKETS = 1000;
const distributedRlFallback = new Map<
  string,
  { count: number; resetAt: number }
>();

function hasPathTraversalAttempt(rawPath: string): boolean {
  const pathOnly = rawPath.split(/[?#]/)[0] || "";
  if (
    !pathOnly.startsWith("/") ||
    pathOnly.startsWith("//") ||
    pathOnly.includes("\\") ||
    pathOnly.includes("\0")
  ) {
    return true;
  }
  if (/(^|\/)\.\.(\/|$)/.test(pathOnly)) {
    return true;
  }
  if (/%2e|%5c|%00/i.test(pathOnly)) {
    return true;
  }
  try {
    const decoded = decodeURIComponent(pathOnly);
    if (
      decoded.includes("\\") ||
      decoded.includes("\0") ||
      /(^|\/)\.\.(\/|$)/.test(decoded)
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function detectImageMimeFromBytes(bytes: Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = bytes.subarray(8, 12).toString("ascii");
    if (
      brand === "avif" ||
      brand === "avis" ||
      brand === "mif1" ||
      brand === "msf1"
    ) {
      return "image/avif";
    }
  }
  return null;
}

function validateStorageUploadRequest(
  pathname: string,
  method: string,
  contentTypeHeader: string,
  bodyBuffer: Buffer | undefined
): string | null {
  if (method !== "POST" && method !== "PUT") return null;
  if (!pathname.startsWith("/storage/v1/object/project-images/")) return null;

  const objectPath = pathname.slice("/storage/v1/object/project-images/".length);
  const extMatch = objectPath.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return "Only JPEG, PNG, GIF, WebP, or AVIF image uploads are allowed.";
  }

  if (!bodyBuffer || bodyBuffer.length === 0) {
    return "Image upload body is empty.";
  }

  const normalizedType = contentTypeHeader.split(";")[0].trim().toLowerCase();
  if (normalizedType === "multipart/form-data") {
    const boundaryMatch = contentTypeHeader.match(
      /boundary=(?:"([^"]+)"|([^;\s]+))/i
    );
    const boundary = boundaryMatch ? boundaryMatch[1] || boundaryMatch[2] : "";
    if (!boundary) {
      return "Invalid multipart upload request.";
    }
    const marker = Buffer.from(`--${boundary}`);
    let pos = bodyBuffer.indexOf(marker);
    let foundFilePart = false;

    while (pos !== -1) {
      const partStart = pos + marker.length;
      if (
        bodyBuffer.subarray(partStart, partStart + 2).toString("ascii") === "--"
      ) {
        break;
      }
      const nextPos = bodyBuffer.indexOf(marker, partStart);
      if (nextPos === -1) break;
      const headerEnd = bodyBuffer.indexOf(Buffer.from("\r\n\r\n"), partStart);
      if (headerEnd === -1 || headerEnd > nextPos) {
        pos = nextPos;
        continue;
      }
      const rawHeaders = bodyBuffer
        .subarray(partStart, headerEnd)
        .toString("utf-8");
      const contentStart = headerEnd + 4;
      const contentEnd =
        bodyBuffer[nextPos - 2] === 0x0d && bodyBuffer[nextPos - 1] === 0x0a
          ? nextPos - 2
          : nextPos;
      const partBody = bodyBuffer.subarray(contentStart, contentEnd);
      if (/filename=/i.test(rawHeaders)) {
        foundFilePart = true;
        if (partBody.length > MAX_IMAGE_BYTES) {
          return "Each image must be 10 MB or smaller.";
        }
        const ctMatch = rawHeaders.match(/content-type:\s*([^\r\n;]+)/i);
        const partMime = ctMatch ? ctMatch[1].trim().toLowerCase() : "";
        if (!ALLOWED_IMAGE_MIME_TYPES.has(partMime)) {
          return "Only JPEG, PNG, GIF, WebP, or AVIF image uploads are allowed.";
        }
        const detectedMime = detectImageMimeFromBytes(partBody);
        if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
          return "Uploaded file content is not a supported image format.";
        }
      }
      pos = nextPos;
    }

    if (!foundFilePart) {
      return "No image file found in upload request.";
    }
    return null;
  }

  if (bodyBuffer.length > MAX_IMAGE_BYTES) {
    return "Each image must be 10 MB or smaller.";
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedType)) {
    return "Only JPEG, PNG, GIF, WebP, or AVIF image uploads are allowed.";
  }
  const detectedMime = detectImageMimeFromBytes(bodyBuffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    return "Uploaded file content is not a supported image format.";
  }
  return null;
}

function getDeliverySigningSecret(): string {
  return (
    process.env.CONTACT_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.EMAILJS_PRIVATE_KEY ||
    ""
  ).trim();
}

function createDeliveryReceiptToken(
  messageId: string,
  ttlSeconds = 600
): string | null {
  const secret = getDeliverySigningSecret();
  if (!secret || !UUID_REGEX.test(messageId)) {
    return null;
  }
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`delivery-receipt:${messageId}.${exp}`)
    .digest("base64url");
  return `${exp}.${sig}`;
}

function verifyDeliveryReceiptToken(messageId: string, token: string): boolean {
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

function hashRateLimitKey(scope: string, ip: string): string {
  const salt = (
    process.env.RATE_LIMIT_SALT ||
    process.env.CONTACT_SIGNING_SECRET ||
    "isradev-rl-v1"
  ).trim();
  const digest = crypto
    .createHash("sha256")
    .update(`${salt}:${scope}:${ip}`)
    .digest("hex")
    .slice(0, 32);
  return `${scope}:${digest}`;
}

async function checkDistributedRateLimit(
  req: Request,
  scope: string,
  windowSeconds: number,
  maxRequests: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const key = hashRateLimitKey(scope, req.ip || req.socket.remoteAddress || "unknown");
  const { url, serviceKey } = getSupabaseRestConfig();

  if (url && serviceKey) {
    try {
      const rpcRes = await fetch(`${url}/rest/v1/rpc/check_rate_limit`, {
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
      if (rpcRes.ok) {
        const result = (await rpcRes.json()) as unknown;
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

  const now = Date.now();
  if (distributedRlFallback.size > MAX_DISTRIBUTED_RL_BUCKETS) {
    for (const [k, v] of distributedRlFallback.entries()) {
      if (now > v.resetAt) distributedRlFallback.delete(k);
    }
  }
  const bucket = distributedRlFallback.get(key);
  if (!bucket || now > bucket.resetAt) {
    distributedRlFallback.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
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

async function verifyAdminRequest(
  req: Request
): Promise<
  { ok: true; userId: string } | { ok: false; status: number; error: string }
> {
  const authHeader =
    typeof req.headers.authorization === "string"
      ? req.headers.authorization.trim()
      : "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  const token = match ? match[1].trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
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
      return { ok: false, status: 401, error: "Invalid or expired session." };
    }
    const userData = (await userRes.json()) as { id?: unknown };
    if (!userData || typeof userData.id !== "string" || !userData.id) {
      return { ok: false, status: 401, error: "Invalid or expired session." };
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
      return { ok: false, status: 403, error: "Administrator access required." };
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
      return { ok: false, status: 403, error: "Administrator access required." };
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

function setNoStore(res: Response) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Pragma", "no-cache");
}

interface StoredMessage {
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

const primaryDataDir = path.join(projectRoot, "data");
const fallbackDataDir = path.join(os.tmpdir(), "isradev-data");

function resolveWritableMessagesFile(): string {
  for (const dir of [primaryDataDir, fallbackDataDir]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return path.join(dir, "messages.json");
    } catch {
      // Try next writable directory
    }
  }
  return path.join(fallbackDataDir, "messages.json");
}

const messagesFile = resolveWritableMessagesFile();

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

async function saveMessage(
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

  try {
    const dir = path.dirname(messagesFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let list: StoredMessage[] = [];
    if (fs.existsSync(messagesFile)) {
      try {
        const raw = await fsPromises.readFile(messagesFile, "utf-8");
        list = JSON.parse(raw);
        if (!Array.isArray(list)) list = [];
      } catch {
        list = [];
      }
    }
    list.unshift(newMsg);
    if (list.length > 500) {
      list = list.slice(0, 500);
    }
    await fsPromises.writeFile(messagesFile, JSON.stringify(list, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to persist contact message to disk:", err);
  }

  const savedToSupabase = await saveMessageToSupabase(newMsg);

  return { saved: newMsg, savedToSupabase };
}

async function getStoredMessages(): Promise<StoredMessage[]> {
  let localMessages: StoredMessage[] = [];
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

async function deleteStoredMessage(id: string): Promise<boolean> {
  let deleted = false;
  try {
    if (fs.existsSync(messagesFile)) {
      const raw = await fsPromises.readFile(messagesFile, "utf-8");
      let list: StoredMessage[] = JSON.parse(raw);
      if (Array.isArray(list)) {
        list = list.filter((m) => m.id !== id);
        await fsPromises.writeFile(messagesFile, JSON.stringify(list, null, 2), "utf-8");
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
      // Ignore Supabase delete error
    }
  }

  return deleted;
}

async function markMessageDelivered(
  id: string,
  deliveryMethod: string
): Promise<boolean> {
  const safeMethod = ALLOWED_DELIVERY_METHODS.has(deliveryMethod)
    ? deliveryMethod
    : "EmailJS";
  let updated = false;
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
      // Ignore Supabase update error
    }
  }

  return updated;
}

function getPublicEmailJsConfig() {
  const serviceId =
    process.env.EMAILJS_SERVICE_ID || process.env.VITE_EMAILJS_SERVICE_ID;
  const templateId =
    process.env.EMAILJS_TEMPLATE_ID || process.env.VITE_EMAILJS_TEMPLATE_ID;
  const publicKey =
    process.env.EMAILJS_PUBLIC_KEY || process.env.VITE_EMAILJS_PUBLIC_KEY;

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

function logContactDeliveryError(error: unknown) {
  if (error instanceof EmailJSResponseStatus) {
    if (error.status === 403) {
      console.warn(
        `EmailJS server-side API disabled (HTTP 403); delegating delivery to browser fallback.`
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

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
  website?: unknown;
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
  return (
    sanitizeHeaderValue(value)
      .replace(/["\\<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "Visitor"
  );
}

function validateContactPayload(body: ContactPayload) {
  const name = typeof body.name === "string" ? sanitizeHeaderValue(body.name) : "";
  const email = typeof body.email === "string" ? sanitizeHeaderValue(body.email) : "";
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

async function sendViaEmailJs(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const serviceId =
    process.env.EMAILJS_SERVICE_ID || process.env.VITE_EMAILJS_SERVICE_ID;
  const templateId =
    process.env.EMAILJS_TEMPLATE_ID || process.env.VITE_EMAILJS_TEMPLATE_ID;
  const publicKey =
    process.env.EMAILJS_PUBLIC_KEY || process.env.VITE_EMAILJS_PUBLIC_KEY;
  const privateKey =
    process.env.EMAILJS_PRIVATE_KEY || process.env.VITE_EMAILJS_PRIVATE_KEY;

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

async function sendViaResend(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return false;
  }

  const fromAddress =
    process.env.RESEND_FROM_EMAIL || "IsraDev Portfolio <onboarding@resend.dev>";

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
    throw new Error(`Resend HTTP ${response.status}`);
  }

  return true;
}

async function sendViaSmtp(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    return false;
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT) || 465;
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

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  const httpServer = http.createServer(app);
  const rawTrustProxyHops = process.env.TRUST_PROXY_HOPS?.trim();
  if (rawTrustProxyHops) {
    const trustProxyHops = Number(rawTrustProxyHops);
    if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) {
      throw new Error("TRUST_PROXY_HOPS must be a non-negative integer.");
    }
    if (trustProxyHops > 0) {
      app.set("trust proxy", trustProxyHops);
    } else if (process.env.K_SERVICE || process.env.NODE_ENV === "production") {
      app.set("trust proxy", "loopback, linklocal, uniquelocal");
    } else {
      app.set("trust proxy", false);
    }
  } else if (process.env.K_SERVICE || process.env.NODE_ENV === "production") {
    app.set("trust proxy", "loopback, linklocal, uniquelocal");
  } else {
    app.set("trust proxy", false);
  }

  const isProd = process.env.NODE_ENV === "production";
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), interest-cohort=()"
    );
    if (isProd || req.secure || req.headers["x-forwarded-proto"] === "https") {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains"
      );
    }
    const cspDirectives = [
      "default-src 'self'",
      isProd
        ? "script-src 'self'"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.emailjs.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      ...(isProd ? ["frame-ancestors 'self'"] : []),
    ];
    res.setHeader("Content-Security-Policy", cspDirectives.join("; "));
    if (isProd) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    }
    next();
  });

  app.all(
    "/api/supabase/{*splat}",
    express.raw({ type: "*/*", limit: "11mb" }),
    async (req: Request, res: Response) => {
      const supabaseBaseUrl = (
        process.env.SUPABASE_URL ||
        process.env.VITE_SUPABASE_URL ||
        ""
      )
        .trim()
        .replace(/\/+$/, "");
      if (!supabaseBaseUrl) {
        return res.status(503).json({ error: "Supabase URL is not configured." });
      }

      const upstreamPath = req.originalUrl.replace(/^\/api\/supabase/, "") || "/";
      const allowedPrefixes = ["/rest/v1/", "/auth/v1/", "/storage/v1/"];
      if (hasPathTraversalAttempt(upstreamPath)) {
        return res.status(403).json({ error: "Unsupported Supabase endpoint." });
      }

      try {
        const baseUrl = new URL(`${supabaseBaseUrl}/`);
        const targetUrl = new URL(upstreamPath, baseUrl);
        if (
          targetUrl.origin !== baseUrl.origin ||
          targetUrl.pathname.includes("..") ||
          !allowedPrefixes.some((prefix) => targetUrl.pathname.startsWith(prefix))
        ) {
          return res.status(403).json({ error: "Unsupported Supabase endpoint." });
        }

        const bodyBuffer =
          req.method !== "GET" &&
          req.method !== "HEAD" &&
          Buffer.isBuffer(req.body) &&
          req.body.length > 0
            ? req.body
            : undefined;
        const contentTypeHeader =
          typeof req.headers["content-type"] === "string"
            ? req.headers["content-type"]
            : "";

        const uploadValidationError = validateStorageUploadRequest(
          targetUrl.pathname,
          req.method,
          contentTypeHeader,
          bodyBuffer
        );
        if (uploadValidationError) {
          return res.status(400).json({ error: uploadValidationError });
        }

        const forwardHeaders = new Headers();
        const allowedRequestHeaders = [
          "apikey",
          "authorization",
          "content-type",
          "accept",
          "accept-profile",
          "content-profile",
          "prefer",
          "range",
          "x-client-info",
          "x-upsert",
          "cache-control",
          "x-supabase-api-version",
        ];
        for (const headerName of allowedRequestHeaders) {
          const rawVal = req.headers[headerName];
          const val = Array.isArray(rawVal) ? rawVal.join(", ") : rawVal;
          if (typeof val === "string" && val.length > 0) {
            forwardHeaders.set(headerName, val);
          }
        }
        const fallbackAnonKey = (
          process.env.SUPABASE_ANON_KEY ||
          process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
          ""
        ).trim();
        if (!forwardHeaders.has("apikey") && fallbackAnonKey) {
          forwardHeaders.set("apikey", fallbackAnonKey);
        }

        const upstreamRes = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: forwardHeaders,
          body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
        });

        res.setHeader("X-Supabase-Proxy", "1");
        const passthroughHeaders = [
          "content-type",
          "content-range",
          "cache-control",
          "x-supabase-api-version",
        ];
        for (const headerName of passthroughHeaders) {
          const val = upstreamRes.headers.get(headerName);
          if (val) {
            res.setHeader(headerName, val);
          }
        }

        const buf = Buffer.from(await upstreamRes.arrayBuffer());
        return res.status(upstreamRes.status).send(buf);
      } catch {
        console.error("Supabase proxy request failed.");
        return res.status(502).json({
          message: "Unable to reach Supabase upstream.",
        });
      }
    }
  );

  app.use("/api/contact", async (req, res, next) => {
    setNoStore(res);
    if (req.method !== "POST" || req.path !== "/") {
      return next();
    }
    const limit = await checkDistributedRateLimit(req, "contact-submit", 600, 5);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      return res.status(429).json({
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many messages. Please try again in a few minutes.",
      });
    }
    return next();
  });
  app.use(express.json({ limit: "32kb" }));

  app.post(
    "/api/contact",
    async (req: Request, res: Response) => {
      try {
        const body =
          req.body && typeof req.body === "object" && !Array.isArray(req.body)
            ? (req.body as ContactPayload)
            : {};

        if (
          body.website !== undefined &&
          body.website !== null &&
          (typeof body.website !== "string" || body.website.trim() !== "")
        ) {
          return res.status(400).json({
            ok: false,
            code: "INVALID_SUBMISSION",
            error: "Invalid form submission.",
          });
        }

        const validation = validateContactPayload(body);
        if ("error" in validation) {
          return res.status(400).json({ ok: false, error: validation.error });
        }

        let delivered = false;
        let deliveryMethod = "none";
        let deliveryError: string | undefined;

        // 1. Attempt EmailJS delivery if configured
        try {
          if (await sendViaEmailJs(validation.data)) {
            delivered = true;
            deliveryMethod = "EmailJS";
          }
        } catch (err) {
          logContactDeliveryError(err);
          deliveryError = "EmailJS delivery failed";
        }

        // 2. Attempt Resend delivery if not yet delivered
        if (!delivered) {
          try {
            if (await sendViaResend(validation.data)) {
              delivered = true;
              deliveryMethod = "Resend";
            }
          } catch (err) {
            logContactDeliveryError(err);
            deliveryError = "Resend delivery failed";
          }
        }

        // 3. Attempt SMTP delivery if not yet delivered
        if (!delivered) {
          try {
            if (await sendViaSmtp(validation.data)) {
              delivered = true;
              deliveryMethod = "SMTP";
            }
          } catch (err) {
            logContactDeliveryError(err);
            deliveryError = "SMTP delivery failed";
          }
        }

        // Safely store every received message so none are lost
        const { saved, savedToSupabase } = await saveMessage(
          validation.data,
          delivered,
          deliveryMethod,
          deliveryError
        );

        const publicEmailJsConfig = !delivered ? getPublicEmailJsConfig() : null;
        const deliveryToken =
          !delivered && publicEmailJsConfig
            ? createDeliveryReceiptToken(saved.id)
            : null;

        console.log(
          `[Contact Form] Message processed. Delivery status: ${
            delivered
              ? `Sent via ${deliveryMethod}`
              : publicEmailJsConfig
                ? "Delegating email delivery to browser EmailJS"
                : "Saved to inbox (email notification not configured/unavailable)"
          }`
        );

        return res.json({
          ok: true,
          delivered,
          deliveryMethod,
          savedToSupabase,
          id: saved.id,
          deliveryToken,
          emailJsConfig: publicEmailJsConfig,
          message: delivered
            ? "Message sent and delivered via email."
            : "Message received and saved to portfolio inbox.",
        });
      } catch {
        console.error("[Contact API Error]: Request failed.");
        return res.status(500).json({
          ok: false,
          error: "Internal server error while processing message.",
        });
      }
    }
  );

  app.all("/api/contact", (req: Request, res: Response) => {
    res.setHeader("Allow", "POST, OPTIONS");
    if (req.method === "OPTIONS") {
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({
      ok: false,
      error: "Method not allowed. Use POST.",
    });
  });

  // Narrow HMAC-signed delivery receipt for browser-side EmailJS fallback
  app.post("/api/contact/delivery", async (req: Request, res: Response) => {
    try {
      const limit = await checkDistributedRateLimit(req, "contact-delivery", 600, 10);
      if (!limit.allowed) {
        res.setHeader("Retry-After", String(limit.retryAfterSec));
        return res.status(429).json({
          ok: false,
          error: "Too many requests. Please try again later.",
        });
      }
      const id = req.body?.id;
      const token = req.body?.token;
      if (
        typeof id !== "string" ||
        !UUID_REGEX.test(id) ||
        typeof token !== "string" ||
        !token
      ) {
        return res.status(400).json({ ok: false, error: "Invalid delivery receipt." });
      }
      if (!verifyDeliveryReceiptToken(id, token)) {
        return res
          .status(403)
          .json({ ok: false, error: "Invalid or expired delivery receipt." });
      }
      const success = await markMessageDelivered(id, "EmailJS");
      return res.json({ ok: success });
    } catch {
      console.error("[API Error] Delivery receipt update failed.");
      return res
        .status(500)
        .json({ ok: false, error: "Unable to record delivery status." });
    }
  });

  // Admin-only guard middleware for all /api/contact/messages endpoints
  const requireAdminMessagesAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    setNoStore(res);
    const limit = await checkDistributedRateLimit(req, "admin-messages", 60, 60);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      return res.status(429).json({
        ok: false,
        error: "Too many requests. Please try again shortly.",
      });
    }
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    return next();
  };

  // Get stored messages for verified admin only
  app.get(
    "/api/contact/messages",
    requireAdminMessagesAuth,
    async (_req: Request, res: Response) => {
      try {
        const messages = await getStoredMessages();
        return res.json({ ok: true, messages });
      } catch {
        console.error("[API Error] Get messages failed.");
        return res.status(500).json({ ok: false, error: "Failed to retrieve messages." });
      }
    }
  );

  // Update delivery status (verified admin only)
  app.patch(
    "/api/contact/messages/:id",
    requireAdminMessagesAuth,
    async (req: Request, res: Response) => {
      try {
        const id = req.params.id;
        if (typeof id !== "string" || !UUID_REGEX.test(id)) {
          return res.status(400).json({ ok: false, error: "Invalid message id." });
        }
        const rawMethod =
          typeof req.body?.deliveryMethod === "string"
            ? req.body.deliveryMethod.trim()
            : "";
        if (
          !rawMethod ||
          !ALLOWED_DELIVERY_METHODS.has(rawMethod) ||
          rawMethod === "none"
        ) {
          return res.status(400).json({ ok: false, error: "Invalid delivery method." });
        }
        const success = await markMessageDelivered(id, rawMethod);
        return res.json({ ok: success });
      } catch {
        console.error("[API Error] Update message status failed.");
        return res
          .status(500)
          .json({ ok: false, error: "Failed to update message status." });
      }
    }
  );

  // Delete a message by ID (verified admin only)
  app.delete(
    "/api/contact/messages/:id",
    requireAdminMessagesAuth,
    async (req: Request, res: Response) => {
      try {
        const id = req.params.id;
        if (typeof id !== "string" || !UUID_REGEX.test(id)) {
          return res.status(400).json({ ok: false, error: "Invalid message id." });
        }
        const success = await deleteStoredMessage(id);
        return res.json({ ok: success });
      } catch {
        console.error("[API Error] Delete message failed.");
        return res.status(500).json({ ok: false, error: "Failed to delete message." });
      }
    }
  );

  // Ensure any unmatched /api/* route returns valid JSON instead of HTML or empty response
  app.all("/api/{*splat}", (_req: Request, res: Response) => {
    return res.status(404).json({
      ok: false,
      error: "API endpoint not found.",
    });
  });

  // Global API error handler middleware (sanitized for clients)
  app.use(
    (
      err: Error & { status?: number; statusCode?: number; type?: string },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      console.error("[Express Global Error]:", err?.name || "UnknownError");
      if (!res.headersSent) {
        const status =
          typeof err?.status === "number"
            ? err.status
            : typeof err?.statusCode === "number"
              ? err.statusCode
              : 500;
        const safeMessage =
          err?.type === "entity.too.large" || status === 413
            ? "Request payload exceeds the allowed size limit."
            : err?.type === "entity.parse.failed" || status === 400
              ? "Invalid request format."
              : status >= 500
                ? "Internal server error."
                : "Request could not be processed.";
        res.status(status).json({
          ok: false,
          error: safeMessage,
        });
      }
    }
  );

  if (process.env.NODE_ENV === "production") {
    const distDir = path.join(projectRoot, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      root: projectRoot,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server failed to start:", error);
  process.exit(1);
});
