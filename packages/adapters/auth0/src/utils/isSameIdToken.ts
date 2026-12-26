import type { Auth0ClaimsLike } from "src/types/Auth0ClaimsLike";

// auth0-spa-js keeps the token itself beside its claims.
export const isSameIdToken = (left: Auth0ClaimsLike, right: Auth0ClaimsLike) =>
  "__raw" in left && "__raw" in right && left.__raw === right.__raw;
