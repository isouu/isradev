export async function parseApiJson(
  response,
  fallbackError = "Unexpected server response."
) {
  const statusLabel = response.statusText
    ? `HTTP ${response.status} ${response.statusText}`
    : `HTTP ${response.status}`;

  let rawText = "";
  try {
    rawText = await response.text();
  } catch (readErr) {
    console.error("Failed to read response body:", {
      url: response.url,
      status: response.status,
      readErr,
    });
    return {
      ok: false,
      status: response.status,
      statusText: response.statusText || "",
      data: null,
      rawText: "",
      error: import.meta.env.DEV
        ? `${fallbackError} (${statusLabel})`
        : fallbackError,
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    console.error("API returned an empty response body:", {
      url: response.url,
      status: response.status,
      statusText: response.statusText,
    });
    return {
      ok: false,
      status: response.status,
      statusText: response.statusText || "",
      data: null,
      rawText,
      error: import.meta.env.DEV
        ? `Empty response from server (${statusLabel})`
        : response.ok
          ? fallbackError
          : `${fallbackError} (${statusLabel})`,
    };
  }

  try {
    const data = JSON.parse(trimmed);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        status: response.status,
        statusText: response.statusText || "",
        data: null,
        rawText,
        error: import.meta.env.DEV
          ? `Invalid JSON structure (${statusLabel})`
          : fallbackError,
      };
    }

    return {
      ok: true,
      status: response.status,
      statusText: response.statusText || "",
      data,
      rawText,
      error: null,
    };
  } catch (parseErr) {
    console.error("Failed to parse API response as JSON:", {
      url: response.url,
      status: response.status,
      statusText: response.statusText,
      parseErr,
      preview: trimmed.slice(0, 300),
    });
    const looksLikeHtml = trimmed.startsWith("<");
    return {
      ok: false,
      status: response.status,
      statusText: response.statusText || "",
      data: null,
      rawText,
      error: looksLikeHtml
        ? import.meta.env.DEV
          ? `Received HTML instead of JSON from ${response.url || "API"} (${statusLabel})`
          : `${fallbackError} (${statusLabel})`
        : trimmed.slice(0, 200),
    };
  }
}
