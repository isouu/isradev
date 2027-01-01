import {
  ALLOWED_DELIVERY_METHODS,
  type ApiRequest,
  type ApiResponse,
  checkDistributedRateLimit,
  deleteStoredMessage,
  isValidUuid,
  markMessageDelivered,
  parseRequestBody,
  sendJson,
  verifyAdminRequest,
} from "../../_contactUtils.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Allow", "PATCH, DELETE, OPTIONS");
      return sendJson(res, 200, { ok: true }, { noStore: true });
    }

    if (req.method !== "PATCH" && req.method !== "DELETE") {
      res.setHeader("Allow", "PATCH, DELETE, OPTIONS");
      return sendJson(
        res,
        405,
        { ok: false, error: "Method not allowed." },
        { noStore: true }
      );
    }

    const limit = await checkDistributedRateLimit(req, "admin-messages", 60, 60);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      return sendJson(
        res,
        429,
        { ok: false, error: "Too many requests. Please try again shortly." },
        { noStore: true }
      );
    }

    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return sendJson(
        res,
        auth.status,
        { ok: false, error: auth.error },
        { noStore: true }
      );
    }

    const rawId = req.query?.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!isValidUuid(id)) {
      return sendJson(
        res,
        400,
        { ok: false, error: "Invalid message id." },
        { noStore: true }
      );
    }

    if (req.method === "PATCH") {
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

      const rawMethod =
        typeof body.deliveryMethod === "string" ? body.deliveryMethod.trim() : "";
      if (!rawMethod || !ALLOWED_DELIVERY_METHODS.has(rawMethod) || rawMethod === "none") {
        return sendJson(
          res,
          400,
          { ok: false, error: "Invalid delivery method." },
          { noStore: true }
        );
      }

      const success = await markMessageDelivered(id, rawMethod);
      return sendJson(res, 200, { ok: success }, { noStore: true });
    }

    const success = await deleteStoredMessage(id);
    return sendJson(res, 200, { ok: success }, { noStore: true });
  } catch {
    console.error("[Vercel Message ID API Error]: Request failed.");
    return sendJson(
      res,
      500,
      { ok: false, error: "Internal server error." },
      { noStore: true }
    );
  }
}
