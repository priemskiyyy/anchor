import type { Auth0UserLike } from "src/types/Auth0UserLike";

export const getSessionContext = ({ org_id, act }: Auth0UserLike) => {
  if (act === undefined) {
    return org_id ?? null;
  }

  // Another impersonator is another session.
  return JSON.stringify([org_id ?? null, act]);
};
