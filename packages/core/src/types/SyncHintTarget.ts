import type { ObservableValue } from "src/types/ObservableValue";
import type { SyncHintSession } from "src/types/SyncHintSession";

/**
 * What `start()` hands each sync hint: a way to ask for a read, and the
 * session's status and key to decide when to.
 *
 * @example
 * ```ts
 * const hint: SyncHint = ({ sync, session }) => session.subscribe(() => console.debug(session.get().status));
 * ```
 */
export type SyncHintTarget = {
  /** Asks for a read of the provider. It never throws; a read that fails is recorded in diagnostics. */
  sync: () => void;
  /** The session's status and key, notified after every committed change; `get()` answers the same view until the state changes. */
  session: ObservableValue<SyncHintSession>;
  /**
   * Calls the listener when a sign-out lands after Anchor stopped waiting for
   * it, and answers its removal. It may have signed out somebody who came
   * meanwhile, in another tab too, while this session does not change at all.
   * A core older than this member hands out none.
   *
   * @example
   * ```ts
   * const tellOtherTabs: SyncHint = ({ onLateEnd }) => {
   *   const stop = onLateEnd?.(() => channel.postMessage("read again"));
   *
   *   return () => stop?.();
   * };
   * ```
   */
  onLateEnd?: (listener: () => void) => () => void;
};
