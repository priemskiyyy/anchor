import type {
  ReadContext,
  SessionAnswer,
  SessionObserver,
} from "@priemskiyyy/anchor";
import type { SupabaseClientLike } from "src/types/SupabaseClientLike";
import type { SupabaseUserLike } from "src/types/SupabaseUserLike";
import { getCurrentSession } from "src/utils/getCurrentSession";
import { getSessionAnswer } from "src/utils/getSessionAnswer";

type SessionReadsOptions<TUser> = {
  sdk: SupabaseClientLike;
  observer: SessionObserver<TUser>;
  mapUser: (user: SupabaseUserLike) => TUser;
};

// supabase-js reports no event for what a slow start finds in the end, so an answer after the timeout would be lost.
export class SessionReads<TUser> {
  #sdk: SupabaseClientLike;
  #observer: SessionObserver<TUser>;
  #mapUser: (user: SupabaseUserLike) => TUser;
  #changes = 0;

  constructor({ sdk, observer, mapUser }: SessionReadsOptions<TUser>) {
    this.#sdk = sdk;
    this.#observer = observer;
    this.#mapUser = mapUser;
  }

  read = async ({ signal }: ReadContext): Promise<SessionAnswer<TUser>> => {
    this.noteChange();

    const change = this.#changes;

    const answer = getSessionAnswer(
      await getCurrentSession(this.#sdk),
      this.#mapUser,
    );

    if (signal.aborted && change === this.#changes) {
      this.#observer.session(answer);
    }

    return answer;
  };

  /** Everything that is newer than the reads that still run. */
  noteChange = () => {
    this.#changes += 1;
  };
}
