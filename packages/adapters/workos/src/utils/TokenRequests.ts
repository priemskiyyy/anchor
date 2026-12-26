import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { WorkosClientLike } from "src/types/WorkosClientLike";
import type { WorkosRefreshes } from "src/types/WorkosRefreshes";
import { isSessionUser } from "src/utils/isSessionUser";

type RunningRequest = {
  /** The session that ended while this ran, which its refresh would bring back. */
  ended: SessionIdentity | null;
};

type TokenRequestsOptions = {
  sdk: WorkosClientLike;
  refreshes: WorkosRefreshes;
  /** Everything that was not trusted in the meantime can be looked at again. */
  onStaleSettled: () => void;
};

// AuthKit stores what a refresh brings also when it was signed out meanwhile.
export class TokenRequests {
  #sdk: WorkosClientLike;
  #refreshes: WorkosRefreshes;
  #onStaleSettled: () => void;
  #running = new Set<RunningRequest>();

  constructor({ sdk, refreshes, onStaleSettled }: TokenRequestsOptions) {
    this.#sdk = sdk;
    this.#refreshes = refreshes;
    this.#onStaleSettled = onStaleSettled;
  }

  request = async (options: { forceRefresh: boolean }) => {
    const running: RunningRequest = { ended: null };

    this.#running.add(running);

    try {
      return await this.#sdk.getAccessToken(options);
    } finally {
      await this.#finish(running);
    }
  };

  noteEnded = (session: SessionIdentity) => {
    for (const running of this.#running) {
      running.ended = running.ended ?? session;
    }
  };

  isStale = () =>
    [...this.#running].some(
      ({ ended }) => ended !== null && this.#holds(ended),
    );

  #holds(session: SessionIdentity) {
    return isSessionUser(
      this.#sdk.getUser(),
      this.#refreshes.getLatestRefresh(),
      session,
    );
  }

  async #finish(running: RunningRequest) {
    const { ended } = running;

    if (ended === null) {
      this.#running.delete(running);

      return;
    }

    try {
      if (this.#holds(ended)) {
        await this.#sdk.signOut({ navigate: false });
      }
    } catch {
      // AuthKit has cleared the session before it asks WorkOS, which knows of this sign-out already.
    }

    this.#running.delete(running);
    this.#onStaleSettled();
  }
}
