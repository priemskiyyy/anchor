import type { Auth0ClaimsLike } from "src/types/Auth0ClaimsLike";

export const getSessionContext = ({ sid, org_id, act }: Auth0ClaimsLike) => {
  if (sid === undefined && org_id === undefined && act === undefined) {
    return null;
  }

  // Another impersonator is another session.
  return JSON.stringify([
    org_id ?? null,
    sid ?? null,
    ...(act === undefined ? [] : [act]),
  ]);
};
