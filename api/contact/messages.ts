import {
  type ApiRequest,
  type ApiResponse,
  checkDistributedRateLimit,
  getStoredMessages,
  sendJson,
  verifyAdminRequest,
} from "../_contactUtils.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Allow", "GET, OPTIONS");
      return sendJson(res, 200, { ok: true }, { noStore: true });
    }

    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, OPTIONS");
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

    const messages = await getStoredMessages();
    return sendJson(res, 200, { ok: true, messages }, { noStore: true });
  } catch {
    console.error("[Vercel Messages API Error]: Failed to retrieve messages.");
    return sendJson(
      res,
      500,
      { ok: false, error: "Failed to retrieve messages." },
      { noStore: true }
    );
  }
}
