import type { IncomingMessage, ServerResponse } from "node:http";

interface ProxyRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_BODY_BYTES = MAX_IMAGE_BYTES + 128 * 1024;
const ALLOWED_PREFIXES = ["/rest/v1/", "/auth/v1/", "/storage/v1/"];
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
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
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
    if (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "msf1") {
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
      if (bodyBuffer.subarray(partStart, partStart + 2).toString("ascii") === "--") {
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
      const isFilePart = /filename=/i.test(rawHeaders);

      if (isFilePart) {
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

  const stripped = (req.url || "/").replace(/^\/api\/supabase/, "") || "/";
  return stripped;
}

async function readRawRequestBuffer(
  req: ProxyRequest
): Promise<Buffer | undefined> {
  if (req.method === "GET" || req.method === "HEAD") {
    return undefined;
  }

  if (req.body !== undefined && req.body !== null) {
    let buf: Buffer;
    if (Buffer.isBuffer(req.body)) {
      buf = req.body;
    } else if (req.body instanceof Uint8Array) {
      buf = Buffer.from(req.body);
    } else if (typeof req.body === "string") {
      buf = Buffer.from(req.body, "utf-8");
    } else {
      buf = Buffer.from(JSON.stringify(req.body), "utf-8");
    }
    if (buf.length > MAX_BODY_BYTES) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    return buf.length > 0 ? buf : undefined;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  return Buffer.concat(chunks);
}

function bufferToArrayBuffer(buf: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy.buffer;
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
  if (hasPathTraversalAttempt(upstreamPath)) {
    return sendJson(res, 403, { error: "Unsupported Supabase endpoint." });
  }

  try {
    const baseUrl = new URL(`${supabaseBaseUrl}/`);
    const targetUrl = new URL(upstreamPath, baseUrl);
    if (
      targetUrl.origin !== baseUrl.origin ||
      targetUrl.pathname.includes("..") ||
      !ALLOWED_PREFIXES.some((prefix) => targetUrl.pathname.startsWith(prefix))
    ) {
      return sendJson(res, 403, { error: "Unsupported Supabase endpoint." });
    }

    const bodyBuffer = await readRawRequestBuffer(req);
    const rawContentType = req.headers["content-type"];
    const contentTypeHeader = Array.isArray(rawContentType)
      ? rawContentType[0] || ""
      : rawContentType || "";

    const uploadValidationError = validateStorageUploadRequest(
      targetUrl.pathname,
      (req.method || "GET").toUpperCase(),
      contentTypeHeader,
      bodyBuffer
    );
    if (uploadValidationError) {
      return sendJson(res, 400, { error: uploadValidationError });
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

    const upstreamRes = await fetch(targetUrl.toString(), {
      method: req.method || "GET",
      headers: forwardHeaders,
      body: bodyBuffer ? bufferToArrayBuffer(bodyBuffer) : undefined,
    });

    res.setHeader("X-Supabase-Proxy", "1");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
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
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return sendJson(res, 413, { error: "Request body exceeds size limit." });
    }
    console.error("[Vercel Supabase Proxy] Request failed.");
    return sendJson(res, 502, {
      message: "Unable to reach Supabase upstream.",
    });
  }
}
