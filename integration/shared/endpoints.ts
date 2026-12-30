export const PAGE = "http://127.0.0.1:4400";

export const KEYCLOAK = "http://127.0.0.1:4480";

export const REALM = "anchor";

export const ISSUER = `${KEYCLOAK}/realms/${REALM}`;

/** Supabase Auth behind the page's own server, at the path Supabase's gateway gives it. */
export const SUPABASE = PAGE;

export const SUPABASE_AUTH = "http://127.0.0.1:4481";

export const FIREBASE_EMULATOR = "127.0.0.1:4482";

export const FIREBASE_PROJECT = "demo-anchor";

export const PASSWORD = "correct-horse";
