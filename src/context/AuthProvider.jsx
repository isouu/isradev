import { useEffect, useRef, useState } from "react";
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

  const verifiedUserIdRef = useRef(null);
  const isSigningInRef = useRef(false);
  const isSigningOutRef = useRef(false);
  const verificationPromiseRef = useRef(null);

  useEffect(() => {
    if (!supabase) {
      return undefined;
    }

    let active = true;
    let authChangeVersion = 0;

    async function verifyCurrentUser(version, sessionUserId) {
      if (!active || version !== authChangeVersion) {
        return;
      }

      if (verificationPromiseRef.current) {
        if (verificationPromiseRef.current.userId === sessionUserId) {
          return;
        }
        try {
          await verificationPromiseRef.current.promise;
        } catch {
          // Handled by previous verification call
        }
        if (!active || version !== authChangeVersion) {
          return;
        }
      }

      const task = getVerifiedAdminUser(supabase);
      const entry = { userId: sessionUserId, promise: task };
      verificationPromiseRef.current = entry;

      try {
        const verifiedUser = await task;
        if (!active || version !== authChangeVersion) {
          return;
        }

        verifiedUserIdRef.current = verifiedUser.id;
        setUser(verifiedUser);
        setAuthError("");
        setSessionExpired(false);
      } catch (error) {
        if (!active || version !== authChangeVersion) {
          return;
        }

        verifiedUserIdRef.current = null;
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
        if (verificationPromiseRef.current === entry) {
          verificationPromiseRef.current = null;
        }
        if (active && version === authChangeVersion) {
          setLoading(false);
        }
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        const hadVerifiedSession = Boolean(verifiedUserIdRef.current);
        verifiedUserIdRef.current = null;
        ++authChangeVersion;
        setUser(null);
        if (
          event === "SIGNED_OUT" &&
          hadVerifiedSession &&
          !isSigningOutRef.current
        ) {
          setSessionExpired(true);
          setAuthError(SESSION_EXPIRED_MESSAGE);
        }
        setLoading(false);
        return;
      }

      const sessionUserId = session.user?.id ?? null;

      // Avoid interrupting or re-verifying when the same verified session refreshes or regains focus
      if (
        sessionUserId &&
        verifiedUserIdRef.current === sessionUserId &&
        (event === "TOKEN_REFRESHED" ||
          event === "SIGNED_IN" ||
          event === "INITIAL_SESSION" ||
          event === "USER_UPDATED")
      ) {
        if (event === "USER_UPDATED" && session.user) {
          setUser(session.user);
        }
        setLoading(false);
        return;
      }

      // signInWithPassword handles its own verification without triggering the full-page session screen
      if (isSigningInRef.current && event === "SIGNED_IN") {
        return;
      }

      // Skip duplicate verification events for the same user while verification is already in flight
      if (
        sessionUserId &&
        verificationPromiseRef.current?.userId === sessionUserId
      ) {
        return;
      }

      const version = ++authChangeVersion;
      if (!verifiedUserIdRef.current) {
        setLoading(true);
      }
      setTimeout(() => {
        void verifyCurrentUser(version, sessionUserId);
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function refreshUser({ showLoading = false } = {}) {
    if (!supabase) {
      const error = new Error(supabaseConfigError);
      setAuthError(error.message);
      throw error;
    }

    if (showLoading && !verifiedUserIdRef.current) {
      setLoading(true);
    }
    try {
      const verifiedUser = await getVerifiedAdminUser(supabase);

      verifiedUserIdRef.current = verifiedUser.id;
      setUser(verifiedUser);
      setAuthError("");
      setSessionExpired(false);
      return verifiedUser;
    } catch (error) {
      verifiedUserIdRef.current = null;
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

    isSigningInRef.current = true;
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

      return await refreshUser({ showLoading: false });
    } catch (error) {
      verifiedUserIdRef.current = null;
      setUser(null);
      setAuthError(getErrorMessage(error));
      throw error;
    } finally {
      isSigningInRef.current = false;
      setLoading(false);
    }
  }

  async function signOut() {
    isSigningOutRef.current = true;
    try {
      if (supabase) {
        await supabase.auth.signOut().catch((err) => {
          console.warn("Supabase signOut error:", err);
        });
      }
      clearAuthTokens();
      verifiedUserIdRef.current = null;
      setUser(null);
      setAuthError("");
      setSessionExpired(false);
    } catch (error) {
      clearAuthTokens();
      verifiedUserIdRef.current = null;
      setUser(null);
      setAuthError(getErrorMessage(error));
      throw error;
    } finally {
      isSigningOutRef.current = false;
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
