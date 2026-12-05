export async function parseApiJson(
  response,
  fallbackError = "Unexpected server response."
) {
  let rawText = "";
  try {
    rawText = await response.text();
  } catch (readErr) {
    console.error("Failed to read response body:", readErr);
    return {
      ok: false,
      status: response.status,
      data: null,
      rawText: "",
      error: fallbackError,
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: response.status,
      data: null,
      rawText,
      error: response.ok
        ? fallbackError
        : `${fallbackError} (HTTP ${response.status})`,
    };
  }

  try {
    const data = JSON.parse(trimmed);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        status: response.status,
        data: null,
        rawText,
        error: fallbackError,
      };
    }

    return {
      ok: true,
      status: response.status,
      data,
      rawText,
      error: null,
    };
  } catch (parseErr) {
    console.error("Failed to parse API response as JSON:", {
      status: response.status,
      parseErr,
      preview: trimmed.slice(0, 300),
    });
    const looksLikeHtml = trimmed.startsWith("<");
    return {
      ok: false,
      status: response.status,
      data: null,
      rawText,
      error: looksLikeHtml
        ? `${fallbackError} (HTTP ${response.status})`
        : trimmed.slice(0, 200),
    };
  }
}
