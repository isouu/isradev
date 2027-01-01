import {
  type ApiRequest,
  type ApiResponse,
  checkDistributedRateLimit,
  isValidUuid,
  markMessageDelivered,
  parseRequestBody,
  sendJson,
  verifyDeliveryReceiptToken,
} from "../_contactUtils.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Allow", "POST, OPTIONS");
      return sendJson(res, 200, { ok: true }, { noStore: true });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      return sendJson(
        res,
        405,
        { ok: false, error: "Method not allowed." },
        { noStore: true }
      );
    }

    const limit = await checkDistributedRateLimit(req, "contact-delivery", 600, 10);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      return sendJson(
        res,
        429,
        { ok: false, error: "Too many requests. Please try again later." },
        { noStore: true }
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await parseRequestBody(req);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return sendJson(
        res,
        400,
        { ok: false, error: "Invalid JSON request body." },
        { noStore: true }
      );
    }

    const id = body.id;
    const token = body.token;
    if (!isValidUuid(id) || typeof token !== "string" || !token) {
      return sendJson(
        res,
        400,
        { ok: false, error: "Invalid delivery receipt." },
        { noStore: true }
      );
    }

    if (!verifyDeliveryReceiptToken(id, token)) {
      return sendJson(
        res,
        403,
        { ok: false, error: "Invalid or expired delivery receipt." },
        { noStore: true }
      );
    }

    const success = await markMessageDelivered(id, "EmailJS");
    return sendJson(res, 200, { ok: success }, { noStore: true });
  } catch {
    console.error("[Vercel Contact Delivery API Error]: Request failed.");
    return sendJson(
      res,
      500,
      { ok: false, error: "Unable to record delivery status." },
      { noStore: true }
    );
  }
}
