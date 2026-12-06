import type { IncomingMessage, ServerResponse } from "node:http";

interface ProxyRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

const MAX_BODY_BYTES = 12 * 1024 * 1024;
const ALLOWED_PREFIXES = ["/rest/v1/", "/auth/v1/", "/storage/v1/"];
const ALLOWED_REQUEST_HEADERS = [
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
const PASSTHROUGH_RESPONSE_HEADERS = [
  "content-type",
  "content-range",
  "cache-control",
  "x-supabase-api-version",
];

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>
) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function getSupabaseProxyConfig() {
  const supabaseBaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const fallbackAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();
  return { supabaseBaseUrl, fallbackAnonKey };
}

function extractUpstreamPath(req: ProxyRequest): string {
  const parsed = new URL(req.url || "/", "http://localhost");
  const queryPathRaw =
    parsed.searchParams.get("__supabase_path") ?? req.query?.__supabase_path;
  const queryPath = Array.isArray(queryPathRaw)
    ? queryPathRaw[0]
    : queryPathRaw;

  if (typeof queryPath === "string" && queryPath.length > 0) {
    parsed.searchParams.delete("__supabase_path");
    const normalizedPath = queryPath.startsWith("/")
      ? queryPath
      : `/${queryPath}`;
    const remainingSearch = parsed.searchParams.toString();
    return remainingSearch
      ? `${normalizedPath}?${remainingSearch}`
      : normalizedPath;
  }

  const stripped = parsed.pathname.replace(/^\/api\/supabase/, "") || "/";
  return `${stripped}${parsed.search}`;
}

function bufferToArrayBuffer(buf: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy.buffer;
}

async function readRawRequestBody(req: ProxyRequest): Promise<BodyInit | undefined> {
  if (req.method === "GET" || req.method === "HEAD") {
    return undefined;
  }

  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      return req.body.length > 0 ? bufferToArrayBuffer(req.body) : undefined;
    }
    if (req.body instanceof Uint8Array) {
      if (req.body.byteLength === 0) return undefined;
      const copy = new Uint8Array(req.body.byteLength);
      copy.set(req.body);
      return copy.buffer;
    }
    if (typeof req.body === "string") {
      return req.body.length > 0 ? req.body : undefined;
    }
    return JSON.stringify(req.body);
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error("Request body exceeds size limit.");
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  return bufferToArrayBuffer(Buffer.concat(chunks));
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: ProxyRequest, res: ServerResponse) {
  const { supabaseBaseUrl, fallbackAnonKey } = getSupabaseProxyConfig();
  if (!supabaseBaseUrl) {
    return sendJson(res, 503, { error: "Supabase URL is not configured." });
  }

  const upstreamPath = extractUpstreamPath(req);
  if (!ALLOWED_PREFIXES.some((prefix) => upstreamPath.startsWith(prefix))) {
    return sendJson(res, 403, { error: "Unsupported Supabase endpoint." });
  }

  try {
    const targetUrl = new URL(upstreamPath, `${supabaseBaseUrl}/`);
    if (targetUrl.origin !== new URL(supabaseBaseUrl).origin) {
      return sendJson(res, 403, { error: "Invalid upstream target." });
    }

    const forwardHeaders = new Headers();
    for (const headerName of ALLOWED_REQUEST_HEADERS) {
      const rawValue = req.headers[headerName];
      const val = Array.isArray(rawValue) ? rawValue.join(", ") : rawValue;
      if (typeof val === "string" && val.length > 0) {
        forwardHeaders.set(headerName, val);
      }
    }

    if (!forwardHeaders.has("apikey") && fallbackAnonKey) {
      forwardHeaders.set("apikey", fallbackAnonKey);
    }

    const body = await readRawRequestBody(req);
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: req.method || "GET",
      headers: forwardHeaders,
      body,
    });

    res.setHeader("X-Supabase-Proxy", "1");
    res.setHeader("X-Content-Type-Options", "nosniff");
    for (const headerName of PASSTHROUGH_RESPONSE_HEADERS) {
      const val = upstreamRes.headers.get(headerName);
      if (val) {
        res.setHeader(headerName, val);
      }
    }

    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.statusCode = upstreamRes.status;
    res.end(buf);
  } catch (error) {
    console.error(
      "[Vercel Supabase Proxy] Request failed:",
      error instanceof Error ? error.message : error
    );
    return sendJson(res, 502, {
      message: "Unable to reach Supabase upstream.",
    });
  }
}
