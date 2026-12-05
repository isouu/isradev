import {
  type ApiRequest,
  type ApiResponse,
  getStoredMessages,
  sendJson,
} from "../_contactUtils.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Allow", "GET, OPTIONS");
      return sendJson(res, 200, { ok: true });
    }

    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, OPTIONS");
      return sendJson(res, 405, {
        ok: false,
        error: "Method not allowed.",
      });
    }

    const messages = await getStoredMessages();
    return sendJson(res, 200, { ok: true, messages });
  } catch (err) {
    console.error("[Vercel Messages API Error]:", err);
    return sendJson(res, 500, {
      ok: false,
      error: "Failed to retrieve messages.",
    });
  }
}
