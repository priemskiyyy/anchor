import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { OidcUserLike } from "src/types/OidcUserLike";
import type { OidcUserManagerLike } from "src/types/OidcUserManagerLike";
import { isSessionUser } from "src/utils/isSessionUser";

type Renewal = {
  promise: Promise<OidcUserLike | null>;
  /** The session that ended while this ran, whose user it brings back. */
  ended: SessionIdentity | null;
};

type UserRenewalsOptions = {
  sdk: OidcUserManagerLike;
  /** Everything that was not trusted in the meantime can be looked at again. */
  onStaleSettled: () => void;
};

// oidc-client-ts starts a renewal for every caller, and stores what it brings also for a user that was removed meanwhile.
export class UserRenewals {
  #sdk: OidcUserManagerLike;
  #onStaleSettled: () => void;
  #running = new Set<Renewal>();

  constructor({ sdk, onStaleSettled }: UserRenewalsOptions) {
    this.#sdk = sdk;
    this.#onStaleSettled = onStaleSettled;
  }

  // A refresh token may be spent only once, so whoever asks meanwhile shares the renewal.
  renew = () => {
    const shared = [...this.#running].find(({ ended }) => ended === null);

    if (shared !== undefined) {
      return shared.promise;
    }

    const renewal: Renewal = { promise: this.#sdk.signinSilent(), ended: null };

    this.#running.add(renewal);

    const handleSettled = async (user: OidcUserLike | null) => {
      try {
        await this.#removeStale(renewal, user);
      } finally {
        this.#running.delete(renewal);
      }

      if (renewal.ended === null) {
        return;
      }

      this.#onStaleSettled();
    };

    // Whoever asked for the renewal hears that it failed.
    renewal.promise
      .then(handleSettled, () => handleSettled(null))
      .catch(() => {
        // The user could not be removed again, so what is there is read.
        this.#onStaleSettled();
      });

    return renewal.promise;
  };

  noteEnded = (session: SessionIdentity) => {
    for (const renewal of this.#running) {
      renewal.ended = renewal.ended ?? session;
    }
  };

  isStale = (user: OidcUserLike) =>
    [...this.#running].some(
      ({ ended }) => ended !== null && isSessionUser(user, ended),
    );

  async #removeStale({ ended }: Renewal, user: OidcUserLike | null) {
    if (ended === null || user === null) {
      return;
    }

    const current = await this.#sdk.getUser();

    // Whoever signed in since holds other tokens.
    if (current?.access_token !== user.access_token) {
      return;
    }

    await this.#sdk.removeUser();
  }
}
