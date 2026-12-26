import type { BetterAuthSessionLike } from "src/types/BetterAuthSessionLike";

// Better Auth's atom keeps the session that was ended until a fetch after it has succeeded, and a slow fetch from before can bring it back.
export class EndedSession {
  #id: string | null = null;

  note = (data: BetterAuthSessionLike | null) => {
    this.#id = data?.session.id ?? this.#id;
  };

  /** What the client holds, without the session that this application has ended. A new login has another id. */
  exclude = (data: BetterAuthSessionLike | null) =>
    data !== null && data.session.id === this.#id ? null : data;
}
