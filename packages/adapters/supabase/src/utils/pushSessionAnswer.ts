import type { SessionAnswer, SessionObserver } from "@priemskiyyy/anchor";

export const pushSessionAnswer = <TUser>(
  observer: SessionObserver<TUser>,
  getAnswer: () => SessionAnswer<TUser>,
) => {
  // supabase-js hands what its listeners throw to whoever signed in or refreshed, so a throw here would fail the application's own call.
  try {
    observer.session(getAnswer());
  } catch {
    observer.invalidate();
  }
};
