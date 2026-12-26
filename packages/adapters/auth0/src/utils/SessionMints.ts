import type { SessionIdentity } from "@priemskiyyy/anchor";
import type { Auth0ClaimsLike } from "src/types/Auth0ClaimsLike";
import type { Auth0ClientLike } from "src/types/Auth0ClientLike";
import { isSameIdToken } from "src/utils/isSameIdToken";
import { isSessionUser } from "src/utils/isSessionUser";

type RunningMint = {
  session: SessionIdentity;
  isEnded: boolean;
  /** auth0-spa-js stores a login only when it answers. */
  isAnswered: boolean;
  /** Whom a read found after the session ended and while this still ran. */
  next: Auth0ClaimsLike | null;
};

type SessionMintsOptions = {
  sdk: Auth0ClientLike;
  /** Auth0 may hold another login than the session a token was asked for, or none. */
  onSessionLost: () => void;
};

// auth0-spa-js reports nothing, and a token it mints can change who is signed in: it signs out by itself when Auth0 refuses, and stores the login of a response that comes after a sign-out, also over somebody who signed in since.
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
    const running: RunningMint = {
      session,
      isEnded: false,
      isAnswered: false,
      next: null,
    };

    this.#running.add(running);

    try {
      const value = await mint();

      running.isAnswered = true;

      return value;
    } finally {
      // auth0-spa-js does not wait for its own sign-out before it rejects, and the caller need not wait for this look.
      setTimeout(() => {
        this.#look(running)
          .catch(() => {
            // Nobody asked for this look, and the next read says what is there.
          })
          .finally(() => this.#running.delete(running));
      }, 0);
    }
  };

  noteEnded = () => {
    for (const running of this.#running) {
      running.isEnded = true;
      // Whoever signed in since has signed out as well.
      running.next = null;
    }
  };

  noteRead = (claims: Auth0ClaimsLike | undefined) => {
    for (const running of this.#running) {
      if (!running.isEnded) {
        continue;
      }

      running.next = claims ?? null;
    }
  };

  async #look({ session, isEnded, isAnswered, next }: RunningMint) {
    const claims = await this.#sdk.getIdTokenClaims();
    const isHeld = isSessionUser(claims, session);

    if (!isEnded) {
      if (!isHeld) {
        this.#onSessionLost();
      }

      return;
    }

    // Nothing was stored, so whoever is there signed in by themselves.
    if (!isAnswered) {
      this.#onSessionLost();

      return;
    }

    // Without an Auth0 session id the same user may have signed in again, and that login stays.
    if (!isHeld || claims?.sid === undefined) {
      return;
    }

    // The same user signed in again, so what the late response stored is theirs. A read that saw that response itself saw no login.
    const isBack =
      next !== null &&
      next.sub === session.principal.subject &&
      !isSameIdToken(next, claims);

    if (!isBack) {
      await this.#sdk.logout({ openUrl: () => {} });
    }

    this.#onSessionLost();
  }
}
