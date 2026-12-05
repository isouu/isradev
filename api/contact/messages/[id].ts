import {
  type ApiRequest,
  type ApiResponse,
  deleteStoredMessage,
  markMessageDelivered,
  parseRequestBody,
  sendJson,
} from "../../_contactUtils.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Allow", "PATCH, DELETE, OPTIONS");
      return sendJson(res, 200, { ok: true });
    }

    const rawId = req.query?.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || typeof id !== "string") {
      return sendJson(res, 400, {
        ok: false,
        error: "Missing message id.",
      });
    }

    if (req.method === "PATCH") {
      let body: Record<string, unknown> = {};
      try {
        const parsed = await parseRequestBody(req);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          body = parsed as Record<string, unknown>;
        }
      } catch {
        // Ignore empty/malformed optional patch body
      }
      const deliveryMethod =
        typeof body.deliveryMethod === "string" && body.deliveryMethod.trim()
          ? body.deliveryMethod.trim().slice(0, 80)
          : "EmailJS";
      const success = await markMessageDelivered(id, deliveryMethod);
      return sendJson(res, 200, { ok: success });
    }

    if (req.method === "DELETE") {
      const success = await deleteStoredMessage(id);
      return sendJson(res, 200, { ok: success });
    }

    res.setHeader("Allow", "PATCH, DELETE, OPTIONS");
    return sendJson(res, 405, {
      ok: false,
      error: "Method not allowed.",
    });
  } catch (err) {
    console.error("[Vercel Message ID API Error]:", err);
    return sendJson(res, 500, {
      ok: false,
      error: "Internal server error.",
    });
  }
}
