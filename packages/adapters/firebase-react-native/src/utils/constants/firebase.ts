/** The adapter's name in diagnostics. */
export const FIREBASE_ADAPTER_NAME = "firebase-react-native";

/** The issuer of every Firebase ID token, followed by the project id. */
export const FIREBASE_ISSUER = "https://securetoken.google.com/";

/** Firebase's codes for a user the native SDKs give no token until they sign in again: a credential that expired, was revoked or is malformed, and an account that is disabled or deleted. */
export const LOGIN_REQUIRED_CODES = Object.freeze({
  "auth/user-token-expired": true,
  "auth/invalid-user-token": true,
  "auth/user-disabled": true,
  "auth/user-not-found": true,
});

/** React Native Firebase's code for a native call made while the native SDK holds no user. */
export const NO_CURRENT_USER = "auth/no-current-user";

/** Firebase ID tokens are sent as bearer credentials. */
export const ID_TOKEN_SCHEME = "Bearer";
