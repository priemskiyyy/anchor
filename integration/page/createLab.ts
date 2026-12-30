import { AnchorError } from "@priemskiyyy/anchor";
import type {
  Anchor,
  AnchorErrorCode,
  AnchorSession,
  SessionState,
} from "@priemskiyyy/anchor";

/** What Playwright can carry out of the page: the state without its functions. */
type LabState<TUser> =
  | { status: "initializing" | "signed-out" }
  | { status: "unavailable"; code: AnchorErrorCode }
  | ({ status: "signed-in" | "action-required" } & Pick<
      AnchorSession<TUser, "api">,
      "key" | "principal" | "user" | "guest"
    >);

const getCode = (error: unknown) => {
  if (!(error instanceof AnchorError)) {
    throw error;
  }

  return error.code;
};

const describe = <TUser>(
  state: SessionState<TUser, "api">,
): LabState<TUser> => {
  if (state.status === "unavailable") {
    return { status: state.status, code: state.error.code };
  }

  if (state.status !== "signed-in" && state.status !== "action-required") {
    return { status: state.status };
  }

  const { key, principal, user, guest } = state.session;

  return { status: state.status, key, principal, user, guest };
};

/** Starts an Anchor and keeps every state it goes through since the page opened. */
export const createLab = <TUser, TNative>(
  anchor: Anchor<TUser, TNative, "api">,
) => {
  const states = [describe(anchor.session.get())];

  anchor.session.subscribe(() => states.push(describe(anchor.session.get())));

  const getSession = () => {
    const state = anchor.session.get();

    if (state.status !== "signed-in") {
      throw new Error(`Expected a session, not ${state.status}.`);
    }

    return state.session;
  };

  return {
    getState: () => describe(anchor.session.get()),
    getStatuses: () => states.map(({ status }) => status),
    getToken: async (forceRefresh = false) => {
      try {
        return await getSession().getToken("api", { forceRefresh });
      } catch (error) {
        return { code: getCode(error) };
      }
    },
    end: async () => getSession().end(),
  };
};
