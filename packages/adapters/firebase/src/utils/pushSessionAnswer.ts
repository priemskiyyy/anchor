import type { SessionAnswer, SessionObserver } from "@priemskiyyy/anchor";

export const pushSessionAnswer = <TUser>(
  observer: SessionObserver<TUser>,
  getAnswer: () => SessionAnswer<TUser>,
) => {
  // Firebase rethrows what the first call of a listener throws where nobody can catch it.
  try {
    observer.session(getAnswer());
  } catch {
    observer.invalidate();
  }
};
