import type { SyncHint } from "@priemskiyyy/anchor";
import type { CrossTabOptions } from "src/types/CrossTabOptions";
import {
  CHANNEL_PREFIX,
  INVALIDATION_MESSAGE,
} from "src/utils/constants/crossTab";

/**
 * Tells the application's other tabs to read the session again, through a
 * `BroadcastChannel`: when this tab finds a session at its start, when its
 * session changes status or key, and when a sign-out of it lands late. The
 * message is only a reason to read: it carries no token, key or state, so a
 * tab never takes another tab's word for who is signed in. Where there is no
 * `BroadcastChannel`, it installs nothing.
 *
 * @example
 * ```ts
 * const anchor = new Anchor({ adapter, hints: [crossTab({ name: "dashboard" })] });
 * ```
 */
export const crossTab =
  ({ name }: CrossTabOptions): SyncHint =>
  ({ sync, session, onLateEnd }) => {
    if (typeof BroadcastChannel === "undefined") {
      return () => {};
    }

    const channel = new BroadcastChannel(`${CHANNEL_PREFIX}${name}`);
    let last = session.get();

    const handleMessage = ({ data }: MessageEvent<unknown>) => {
      if (data !== INVALIDATION_MESSAGE) {
        return;
      }

      sync();
    };

    const tellOthers = () => channel.postMessage(INVALIDATION_MESSAGE);

    const handleSessionChange = () => {
      const current = session.get();
      const previous = last;

      last = current;

      // Somebody may just have come back from a login page. That nobody is there is no news to the others.
      if (previous.status === "initializing" && current.key === null) {
        return;
      }

      if (previous.status === current.status && previous.key === current.key) {
        return;
      }

      tellOthers();
    };

    channel.addEventListener("message", handleMessage);

    const unsubscribe = session.subscribe(handleSessionChange);
    const stopLateEnds = onLateEnd?.(tellOthers);

    // A closed channel receives nothing, so its listener goes with it.
    return () => {
      unsubscribe();
      stopLateEnds?.();
      channel.close();
    };
  };
