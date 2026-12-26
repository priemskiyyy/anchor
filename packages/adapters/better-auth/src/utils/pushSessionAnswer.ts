import type { SessionAnswer, SessionObserver } from "@priemskiyyy/anchor";

export const pushSessionAnswer = <TUser>(
  observer: SessionObserver<TUser>,
  getAnswer: () => SessionAnswer<TUser>,
) => {
  try {
    observer.session(getAnswer());
  } catch {
    // Better Auth would show what is thrown here as an error of its own session. Asking for a read is no way out: a read fetches, and each fetch pushes again.
  }
};
