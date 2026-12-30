/** The adapter's name in diagnostics. */
export const FIREBASE_ADAPTER_NAME = "firebase";

/** The issuer of every Firebase ID token, followed by the project id. */
export const FIREBASE_ISSUER = "https://securetoken.google.com/";

/** Firebase's codes for a user it gives no token until they sign in again: a credential that expired or was revoked, a disabled account, and a refresh token it refuses. */
export const LOGIN_REQUIRED_CODES = Object.freeze({
  "auth/user-token-expired": true,
  "auth/user-disabled": true,
  "auth/invalid-refresh-token": true,
});

/** Firebase ID tokens are sent as bearer credentials. */
export const ID_TOKEN_SCHEME = "Bearer";
