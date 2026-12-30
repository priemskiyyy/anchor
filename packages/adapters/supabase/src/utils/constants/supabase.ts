/** The adapter's name in diagnostics. */
export const SUPABASE_ADAPTER_NAME = "supabase";

/** The authority of every Supabase principal; Supabase user ids are UUIDs, unique across projects in practice. */
export const SUPABASE_AUTHORITY = "supabase";

/** The narrowest sign-out Supabase offers: this session, revoked on the server and cleared locally, never the user's other sessions. */
export const LOCAL_SCOPE = Object.freeze({ scope: "local" });

/** The event supabase-js emits to a new subscriber, with a null session even when initialization failed, so it is no evidence of signing out. */
export const INITIAL_SESSION_EVENT = "INITIAL_SESSION";

/** The error supabase-js answers when Supabase Auth no longer holds the session it was asked about. */
export const SESSION_MISSING_ERROR_NAME = "AuthSessionMissingError";

/** The codes Supabase Auth refuses a refresh with when only a new login can go on: a refresh token that is unknown, spent or past its session's lifetime, and a user it no longer has or has banned. */
export const LOGIN_REQUIRED_CODES = Object.freeze({
  refresh_token_not_found: true,
  refresh_token_already_used: true,
  session_expired: true,
  user_banned: true,
  user_not_found: true,
});
