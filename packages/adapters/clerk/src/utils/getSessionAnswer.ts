import type { SessionAnswer } from "@priemskiyyy/anchor";
import type { ClerkSessionLike } from "src/types/ClerkSessionLike";
import type { ClerkUserLike } from "src/types/ClerkUserLike";
import { SIGNED_OUT_ANSWER } from "src/utils/constants/answers";
import { getSessionContext } from "src/utils/getSessionContext";
import { getSessionStatus } from "src/utils/getSessionStatus";

export const getSessionAnswer = <TUser>(
  frontendApi: string,
  session: ClerkSessionLike | null,
  mapUser: (user: ClerkUserLike) => TUser,
): SessionAnswer<TUser> => {
  if (session === null) {
    return SIGNED_OUT_ANSWER;
  }

  return {
    ...getSessionStatus(session),
    principal: {
      authority: `https://${frontendApi}`,
      subject: session.user.id,
      tenant: null,
    },
    get user() {
      return mapUser(session.user);
    },
    context: getSessionContext(session),
    guest: false,
    impersonated: session.actor !== null,
  };
};
