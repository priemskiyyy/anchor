import { AnchorError } from "@priemskiyyy/anchor";
import type { BetterAuthSessionAtomLike } from "src/types/BetterAuthSessionAtomLike";
import type { BetterAuthSessionStateLike } from "src/types/BetterAuthSessionStateLike";
import { isFetchSettled } from "src/utils/isFetchSettled";

export const getSettledSessionState = (
  atom: BetterAuthSessionAtomLike,
  signal: AbortSignal,
) =>
  new Promise<BetterAuthSessionStateLike>((resolve, reject) => {
    const current = atom.get();

    if (isFetchSettled(current)) {
      resolve(current);

      return;
    }

    const aborted = new AnchorError({
      code: "ABORTED",
      message: "The read stopped waiting for Better Auth's session fetch.",
    });

    // The signal that aborted before says nothing any more, so a listener would stay.
    if (signal.aborted) {
      reject(aborted);

      return;
    }

    const handleAbort = () => {
      unlisten();
      reject(aborted);
    };

    const unlisten = atom.listen((value) => {
      if (!isFetchSettled(value)) {
        return;
      }

      unlisten();
      signal.removeEventListener("abort", handleAbort);
      resolve(value);
    });

    signal.addEventListener("abort", handleAbort);
  });
