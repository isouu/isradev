export function clearAuthTokens() {
  if (typeof window === "undefined") {
    return;
  }
  const cleanStorage = (storage) => {
    if (!storage) return;
    const authKeys = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        key &&
        (key.startsWith("sb-") ||
          key.includes("supabase.auth.token") ||
          key.includes("supabase-auth-token") ||
          key.startsWith("supabase.auth.") ||
          key.includes("auth-token"))
      ) {
        authKeys.push(key);
      }
    }
    for (const key of authKeys) {
      storage.removeItem(key);
    }
  };

  try {
    cleanStorage(window.localStorage);
  } catch (err) {
    console.warn("Could not clean localStorage auth tokens:", err);
  }
  try {
    cleanStorage(window.sessionStorage);
  } catch (err) {
    console.warn("Could not clean sessionStorage auth tokens:", err);
  }
}
