import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { Auth0ClientLike } from "src/types/Auth0ClientLike";
import { isSessionUser } from "src/utils/isSessionUser";

type RunningMint = { session: SessionIdentity; isEnded: boolean };

type SessionMintsOptions = {
  sdk: Auth0ClientLike;
  /** Auth0 holds another login than the session a token was asked for, or none. */
  onSessionLost: () => void;
};

// auth0-spa-js reports nothing, and a token it mints can change who is signed in: it signs out by itself when Auth0 refuses, and stores the login of a response that comes after a sign-out.
export class SessionMints {
  #sdk: Auth0ClientLike;
  #onSessionLost: () => void;
  #running = new Set<RunningMint>();

  constructor({ sdk, onSessionLost }: SessionMintsOptions) {
    this.#sdk = sdk;
    this.#onSessionLost = onSessionLost;
  }

  run = async <TValue>(
    session: SessionIdentity,
    mint: () => Promise<TValue>,
  ) => {
    const running: RunningMint = { session, isEnded: false };

    this.#running.add(running);

    try {
      return await mint();
    } finally {
      // auth0-spa-js does not wait for its own sign-out before it rejects, and the caller need not wait for this look.
      setTimeout(() => {
        this.#look(running).catch(() => {
          // Nobody asked for this look, and the next read says what is there.
        });
      }, 0);
    }
  };

  noteEnded = () => {
    for (const running of this.#running) {
      running.isEnded = true;
    }
  };

  async #look(running: RunningMint) {
    const claims = await this.#sdk.getIdTokenClaims();
    const isHeld = isSessionUser(claims, running.session);

    this.#running.delete(running);

    if (!running.isEnded) {
      if (!isHeld) {
        this.#onSessionLost();
      }

      return;
    }

    // Without an Auth0 session id the same user may have signed in again, and that login stays.
    if (!isHeld || claims?.sid === undefined) {
      return;
    }

    await this.#sdk.logout({ openUrl: () => {} });
  }
}
