import {
  type ApiRequest,
  type ApiResponse,
  type ContactPayload,
  checkDistributedRateLimit,
  createDeliveryReceiptToken,
  getPublicEmailJsConfig,
  logContactDeliveryError,
  parseRequestBody,
  saveMessage,
  sendJson,
  sendViaEmailJs,
  sendViaResend,
  sendViaSmtp,
  validateContactPayload,
} from "./_contactUtils.js";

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

    const limit = await checkDistributedRateLimit(req, "contact-submit", 600, 5);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      return sendJson(
        res,
        429,
        {
          ok: false,
          code: "RATE_LIMITED",
          error: "Too many messages. Please try again in a few minutes.",
        },
        { noStore: true }
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = await parseRequestBody(req);
    } catch {
      return sendJson(
        res,
        400,
        { ok: false, error: "Invalid JSON request body." },
        { noStore: true }
      );
    }

    const body: ContactPayload =
      parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)
        ? (parsedBody as ContactPayload)
        : {};

    if (
      body.website !== undefined &&
      body.website !== null &&
      (typeof body.website !== "string" || body.website.trim() !== "")
    ) {
      return sendJson(
        res,
        400,
        {
          ok: false,
          code: "INVALID_SUBMISSION",
          error: "Invalid form submission.",
        },
        { noStore: true }
      );
    }

    const validation = validateContactPayload(body);
    if ("error" in validation) {
      return sendJson(
        res,
        400,
        { ok: false, error: validation.error },
        { noStore: true }
      );
    }

    let delivered = false;
    let deliveryMethod = "none";
    let deliveryError: string | undefined;

    try {
      if (await sendViaEmailJs(validation.data)) {
        delivered = true;
        deliveryMethod = "EmailJS";
      }
    } catch (err) {
      logContactDeliveryError(err);
      deliveryError = "EmailJS delivery failed";
    }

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
      `[Vercel Contact Form] Message processed. Status: ${
        delivered
          ? `Sent via ${deliveryMethod}`
          : publicEmailJsConfig
            ? "Delegating to browser EmailJS"
            : "Saved to inbox"
      }`
    );

    return sendJson(
      res,
      200,
      {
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
      },
      { noStore: true }
    );
  } catch {
    console.error("[Vercel Contact API Uncaught Error]: Request failed.");
    return sendJson(
      res,
      500,
      { ok: false, error: "Internal server error while processing message." },
      { noStore: true }
    );
  }
}
