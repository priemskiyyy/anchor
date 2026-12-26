import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { OidcUserLike } from "src/types/OidcUserLike";
import type { OidcUserManagerLike } from "src/types/OidcUserManagerLike";
import { isSessionUser } from "src/utils/isSessionUser";

type Renewal = {
  promise: Promise<OidcUserLike | null>;
  /** The session that ended while this ran, whose user it brings back. */
  ended: SessionIdentity | null;
};

// Every UserManager has it. `OidcUserManagerLike` does not ask for it, so one without it loses a login that a late renewal replaced.
type Sdk = OidcUserManagerLike & {
  storeUser?: (user: OidcUserLike) => Promise<void>;
};

type UserRenewalsOptions = {
  sdk: Sdk;
  /** Everything that was not trusted in the meantime can be looked at again. */
  onStaleSettled: () => void;
};

// oidc-client-ts starts a renewal for every caller, and stores what it brings also for a user that was removed meanwhile, or over one that signed in since.
export class UserRenewals {
  #sdk: Sdk;
  #onStaleSettled: () => void;
  #running = new Set<Renewal>();
  #loaded: OidcUserLike[] = [];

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
        await this.#undoStale(renewal, user);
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

  noteUnloaded = () => {
    this.#loaded = [];
  };

  /** Hands over a user who was loaded, unless a renewal of an ended session brought them. */
  admit = (user: OidcUserLike, handleUser: (user: OidcUserLike) => void) => {
    const ended = [...this.#running].flatMap((renewal) =>
      renewal.ended === null ? [] : [renewal.ended],
    );

    if (ended.length === 0) {
      this.#loaded = [];
      handleUser(user);

      return;
    }

    this.#loaded.push(user);

    if (!ended.some((session) => isSessionUser(user, session))) {
      handleUser(user);

      return;
    }

    // oidc-client-ts tells of the user of a renewal right before the renewal itself ends, and of a login without any. So one task later a late user is not here any more.
    setTimeout(() => {
      if (this.#loaded.at(-1) !== user) {
        return;
      }

      handleUser(user);
    }, 0);
  };

  async #undoStale({ ended }: Renewal, user: OidcUserLike | null) {
    if (ended === null || user === null) {
      return;
    }

    this.#loaded = this.#loaded.filter((loaded) => loaded !== user);

    const login = this.#loaded.at(-1);
    const current = await this.#sdk.getUser();

    // Whoever signed in after that holds other tokens.
    if (current?.access_token !== user.access_token) {
      return;
    }

    if (login !== undefined && this.#sdk.storeUser !== undefined) {
      await this.#sdk.storeUser(login);

      return;
    }

    await this.#sdk.removeUser();
  }
}
