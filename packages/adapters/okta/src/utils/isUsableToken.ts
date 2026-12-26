import type { OktaAuthLike } from "src/types/OktaAuthLike";

export const isUsableToken = (sdk: OktaAuthLike, token: unknown) =>
  typeof token === "object" &&
  token !== null &&
  // okta-auth-js puts it on both tokens.
  "expiresAt" in token &&
  typeof token.expiresAt === "number" &&
  !sdk.tokenManager.hasExpired({ expiresAt: token.expiresAt });
