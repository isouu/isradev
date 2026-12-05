import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigError =
  !supabaseUrl || !supabasePublishableKey
    ? "Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY."
    : null;

const normalizedSupabaseUrl = supabaseUrl
  ? supabaseUrl.replace(/\/+$/, "")
  : "";

async function proxiedSupabaseFetch(input, init) {
  const rawUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  if (
    typeof window !== "undefined" &&
    normalizedSupabaseUrl &&
    rawUrl.startsWith(normalizedSupabaseUrl)
  ) {
    const suffix = rawUrl.slice(normalizedSupabaseUrl.length);
    const isProxyablePath =
      suffix.startsWith("/rest/v1/") ||
      suffix.startsWith("/auth/v1/") ||
      suffix.startsWith("/storage/v1/");

    if (isProxyablePath) {
      const proxyUrl = `${window.location.origin}/api/supabase${suffix}`;
      try {
        const proxyInit =
          input instanceof Request && !init
            ? {
                method: input.method,
                headers: input.headers,
                body:
                  input.method !== "GET" && input.method !== "HEAD"
                    ? await input.clone().arrayBuffer()
                    : undefined,
                signal: input.signal,
              }
            : init;

        const proxyRes = await fetch(proxyUrl, proxyInit);
        if (proxyRes.headers.get("x-supabase-proxy") === "1") {
          return proxyRes;
        }
      } catch {
        // Fall back to direct Supabase fetch if proxy is unavailable
      }
    }
  }

  return fetch(input, init);
}

export const supabase = supabaseConfigError
  ? null
  : createClient(supabaseUrl, supabasePublishableKey, {
      global: {
        fetch: proxiedSupabaseFetch,
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });