import express from "express";
import type { NextFunction, Request, Response } from "express";
import nodemailer from "nodemailer";
import emailjs, { EmailJSResponseStatus } from "@emailjs/nodejs";
import { rateLimit } from "express-rate-limit";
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
        `EmailJS server-side API disabled (HTTP 403); delegating delivery to browser fallback.`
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

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
  website?: unknown;
}

const contactRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      ok: false,
      code: "RATE_LIMITED",
      error: "Too many messages. Please try again in a few minutes.",
    });
  },
});

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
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
    const errText = await response.text().catch(() => "Unknown Resend error");
    throw new Error(`Email delivery failed (${response.status}): ${errText}`);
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

async function startServer() {
  const app = express();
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

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.all(
    "/api/supabase/{*splat}",
    express.raw({ type: "*/*", limit: "12mb" }),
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
      if (!allowedPrefixes.some((prefix) => upstreamPath.startsWith(prefix))) {
        return res.status(403).json({ error: "Unsupported Supabase endpoint." });
      }

      try {
        const targetUrl = new URL(upstreamPath, `${supabaseBaseUrl}/`);
        if (targetUrl.origin !== new URL(supabaseBaseUrl).origin) {
          return res.status(403).json({ error: "Invalid upstream target." });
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

        const hasBody =
          req.method !== "GET" &&
          req.method !== "HEAD" &&
          Buffer.isBuffer(req.body) &&
          req.body.length > 0;

        const upstreamRes = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: forwardHeaders,
          body: hasBody ? new Uint8Array(req.body) : undefined,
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
      } catch (error) {
        console.error(
          "Supabase proxy request failed:",
          error instanceof Error ? error.message : error
        );
        return res.status(502).json({
          message: "Unable to reach Supabase upstream.",
        });
      }
    }
  );

  app.use("/api/contact", (req, res, next) => {
    if (req.method !== "POST") {
      return next();
    }
    return contactRateLimiter(req, res, next);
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
          deliveryError = err instanceof Error ? err.message : "EmailJS delivery failed";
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
            deliveryError = err instanceof Error ? err.message : "Resend delivery failed";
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
            deliveryError = err instanceof Error ? err.message : "SMTP delivery failed";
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

        console.log(
          `[Contact Form] Received message from "${validation.data.name}" <${validation.data.email}>. Delivery status: ${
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
          emailJsConfig: publicEmailJsConfig,
          message: delivered
            ? "Message sent and delivered via email."
            : "Message received and saved to portfolio inbox.",
        });
      } catch (handlerErr) {
        console.error("[Contact API Error - Uncaught Exception]:", handlerErr);
        return res.status(500).json({
          ok: false,
          error: handlerErr instanceof Error ? handlerErr.message : "Internal server error while processing message.",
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

  // Get stored messages for admin
  app.get("/api/contact/messages", async (_req: Request, res: Response) => {
    try {
      const messages = await getStoredMessages();
      return res.json({ ok: true, messages });
    } catch (err) {
      console.error("[API Error] Get messages failed:", err);
      return res.status(500).json({ ok: false, error: "Failed to retrieve messages." });
    }
  });

  // Update delivery status after browser-side EmailJS fallback succeeds
  app.patch("/api/contact/messages/:id", async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      if (!id || typeof id !== "string") {
        return res.status(400).json({ ok: false, error: "Missing message id." });
      }
      const deliveryMethod =
        typeof req.body?.deliveryMethod === "string" &&
        req.body.deliveryMethod.trim()
          ? req.body.deliveryMethod.trim().slice(0, 80)
          : "EmailJS";
      const success = await markMessageDelivered(id, deliveryMethod);
      return res.json({ ok: success });
    } catch (err) {
      console.error("[API Error] Update message status failed:", err);
      return res.status(500).json({ ok: false, error: "Failed to update message status." });
    }
  });

  // Delete a message by ID
  app.delete("/api/contact/messages/:id", async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      if (!id || typeof id !== "string") {
        return res.status(400).json({ ok: false, error: "Missing message id." });
      }
      const success = await deleteStoredMessage(id);
      return res.json({ ok: success });
    } catch (err) {
      console.error("[API Error] Delete message failed:", err);
      return res.status(500).json({ ok: false, error: "Failed to delete message." });
    }
  });

  // Ensure any unmatched /api/* route returns valid JSON instead of HTML or empty response
  app.all("/api/{*splat}", (_req: Request, res: Response) => {
    return res.status(404).json({
      ok: false,
      error: "API endpoint not found.",
    });
  });

  // Global API error handler middleware
  app.use(
    (
      err: Error & { status?: number; statusCode?: number },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      console.error("[Express Global Error]:", err);
      if (!res.headersSent) {
        const status =
          typeof err?.status === "number"
            ? err.status
            : typeof err?.statusCode === "number"
              ? err.statusCode
              : 500;
        res.status(status).json({
          ok: false,
          error:
            err instanceof Error && err.message
              ? err.message
              : "Internal server error",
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
