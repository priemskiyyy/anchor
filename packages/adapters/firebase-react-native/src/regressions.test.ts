import { Anchor } from "@priemskiyyy/anchor";
import { createFakeFirebaseAuth } from "src/fakeFirebaseAuth.fixture";
import { firebase } from "src/firebase";
import { expect, test } from "vitest";

test("ending a session never signs out the user who signed in while the adapter asked the native SDK whose token it holds", async () => {
  const fake = createFakeFirebaseAuth();
  const anchor = new Anchor({ adapter: firebase({ sdk: fake.sdk }) });

  fake.signIn("ada");
  await anchor.start();

  const state = anchor.session.get();
  const user = fake.current();

  if (state.status !== "signed-in" || user === null) {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  let failRefresh: (error: unknown) => void = () => {};

  // Ada's ID token expired, so the native SDK asks the network, which times out.
  user.getIdTokenResult = () =>
    new Promise((_resolve, reject) => {
      failRefresh = reject;
    });

  const ending = state.session.end();

  await Promise.resolve();
  fake.signIn("grace");
  failRefresh(
    Object.assign(new Error("[auth/network-request-failed] Timed out."), {
      code: "auth/network-request-failed",
    }),
  );

  const result = await ending;

  expect(
    fake.nativeUser(),
    "both the native SDK and its JavaScript mirror hold grace, and nobody asked to end her session",
  ).toBe("grace");
  expect(result).toEqual({
    local: "not-applicable",
    remote: "not-applicable",
    navigation: null,
  });
});
