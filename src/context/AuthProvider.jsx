import { useEffect, useState } from "react";
import { AuthContext } from "./AuthContext.js";
import { supabase, supabaseConfigError } from "../lib/supabaseClient";
import { clearAuthTokens } from "../lib/authStorage.js";

const SESSION_EXPIRED_MESSAGE =
  "Your session has expired. Please sign in again.";
const ADMIN_REQUIRED_MESSAGE =
  "This account is not authorized to manage projects.";

function getErrorMessage(error) {
  return error instanceof Error ? error.message : "Authentication failed.";
}

function isSessionExpiredError(error) {
  return (
    error?.status === 401 ||
    error?.name === "AuthSessionMissingError" ||
    ["invalid_jwt", "refresh_token_not_found", "session_not_found"].includes(
      error?.code
    )
  );
}

async function getVerifiedAdminUser(client) {
  const { data, error } = await client.auth.getUser();
  if (error) {
    clearAuthTokens();
    throw error;
  }
  if (!data.user) {
    clearAuthTokens();
    throw new Error("Supabase did not return a verified user.");
  }
  const { data: isAdmin, error: authorizationError } =
    await client.rpc("is_project_admin");
  if (authorizationError) {
    throw authorizationError;
  }
  if (isAdmin !== true) {
    clearAuthTokens();
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) {
      throw new Error(
        `${ADMIN_REQUIRED_MESSAGE} ${getErrorMessage(signOutError)}`
      );
    }
    throw new Error(ADMIN_REQUIRED_MESSAGE);
  }
  return data.user;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!supabaseConfigError);
  const [authError, setAuthError] = useState(supabaseConfigError ?? "");
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    if (!supabase) {
      return undefined;
    }

    let active = true;
    let authChangeVersion = 0;

    async function verifyCurrentUser(version) {
      if (!active || version !== authChangeVersion) {
        return;
      }

      try {
        const verifiedUser = await getVerifiedAdminUser(supabase);
        if (!active || version !== authChangeVersion) {
          return;
        }

        setUser(verifiedUser);
        setAuthError("");
        setSessionExpired(false);
      } catch (error) {
        if (!active || version !== authChangeVersion) {
          return;
        }

        setUser(null);
        if (isSessionExpiredError(error)) {
          setSessionExpired(true);
          setAuthError(SESSION_EXPIRED_MESSAGE);
          try {
            const { error: signOutError } = await supabase.auth.signOut();
            if (signOutError && active) {
              setAuthError(
                `${SESSION_EXPIRED_MESSAGE} ${signOutError.message}`
              );
            }
          } catch (signOutError) {
            if (active) {
              setAuthError(
                `${SESSION_EXPIRED_MESSAGE} ${getErrorMessage(signOutError)}`
              );
            }
          }
        } else {
          setAuthError(getErrorMessage(error));
        }
      } finally {
        if (active && version === authChangeVersion) {
          setLoading(false);
        }
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const version = ++authChangeVersion;
      if (!session) {
        setUser(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setTimeout(() => {
        void verifyCurrentUser(version);
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function refreshUser() {
    if (!supabase) {
      const error = new Error(supabaseConfigError);
      setAuthError(error.message);
      throw error;
    }

    setLoading(true);
    try {
      const verifiedUser = await getVerifiedAdminUser(supabase);

      setUser(verifiedUser);
      setAuthError("");
      setSessionExpired(false);
      return verifiedUser;
    } catch (error) {
      setUser(null);
      setAuthError(
        isSessionExpiredError(error)
          ? SESSION_EXPIRED_MESSAGE
          : getErrorMessage(error)
      );
      setSessionExpired(isSessionExpiredError(error));
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function signInWithPassword(email, password) {
    if (!supabase) {
      const error = new Error(supabaseConfigError);
      setAuthError(error.message);
      throw error;
    }

    setLoading(true);
    setAuthError("");
    setSessionExpired(false);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        throw error;
      }

      return await refreshUser();
    } catch (error) {
      setUser(null);
      setAuthError(getErrorMessage(error));
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setLoading(true);
    try {
      if (supabase) {
        await supabase.auth.signOut().catch((err) => {
          console.warn("Supabase signOut error:", err);
        });
      }
      clearAuthTokens();
      setUser(null);
      setAuthError("");
      setSessionExpired(false);
    } catch (error) {
      clearAuthTokens();
      setUser(null);
      setAuthError(getErrorMessage(error));
      throw error;
    } finally {
      setLoading(false);
    }
  }

  const value = {
    user,
    loading,
    authError,
    sessionExpired,
    signInWithPassword,
    signOut,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
