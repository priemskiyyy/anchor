import type { BetterAuthSessionLike } from "src/types/BetterAuthSessionLike";

// Better Auth's atom keeps the session that was ended until a fetch after it has succeeded, and a slow fetch from before can bring it back.
export class EndedSession {
  #ids = new Set<string>();

  note = (data: BetterAuthSessionLike | null) => {
    if (data === null) {
      return;
    }

    this.#ids.add(data.session.id);
  };

  /** What the client holds, without a session that this application has ended. A new login has another id. */
  exclude = (data: BetterAuthSessionLike | null) =>
    data !== null && this.#ids.has(data.session.id) ? null : data;
}
