import {
  type ApiRequest,
  type ApiResponse,
  type ContactPayload,
  checkRateLimit,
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
      return sendJson(res, 200, { ok: true });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      return sendJson(res, 405, {
        ok: false,
        error: "Method not allowed.",
      });
    }

    if (!checkRateLimit(req)) {
      return sendJson(res, 429, {
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many messages. Please try again in a few minutes.",
      });
    }

    let parsedBody: unknown;
    try {
      parsedBody = await parseRequestBody(req);
    } catch (parseErr) {
      console.error("[Vercel Contact API] Invalid JSON body:", parseErr);
      return sendJson(res, 400, {
        ok: false,
        error: "Invalid JSON request body.",
      });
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
      return sendJson(res, 400, {
        ok: false,
        code: "INVALID_SUBMISSION",
        error: "Invalid form submission.",
      });
    }

    const validation = validateContactPayload(body);
    if ("error" in validation) {
      return sendJson(res, 400, {
        ok: false,
        error: validation.error,
      });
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
      deliveryError =
        err instanceof Error ? err.message : "EmailJS delivery failed";
    }

    if (!delivered) {
      try {
        if (await sendViaResend(validation.data)) {
          delivered = true;
          deliveryMethod = "Resend";
        }
      } catch (err) {
        logContactDeliveryError(err);
        deliveryError =
          err instanceof Error ? err.message : "Resend delivery failed";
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
        deliveryError =
          err instanceof Error ? err.message : "SMTP delivery failed";
      }
    }

    const { saved, savedToSupabase } = await saveMessage(
      validation.data,
      delivered,
      deliveryMethod,
      deliveryError
    );

    const publicEmailJsConfig = !delivered ? getPublicEmailJsConfig() : null;

    console.log(
      `[Vercel Contact Form] Received message from "${validation.data.name}" <${validation.data.email}>. Status: ${
        delivered
          ? `Sent via ${deliveryMethod}`
          : publicEmailJsConfig
            ? "Delegating to browser EmailJS"
            : "Saved to inbox (email notification not configured)"
      }`
    );

    return sendJson(res, 200, {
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
  } catch (err) {
    console.error("[Vercel Contact API Uncaught Error]:", err);
    return sendJson(res, 500, {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Internal server error while processing message.",
    });
  }
}
