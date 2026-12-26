import { handleAuthEvent } from "src/utils/handleAuthEvent";
import { expect, test, vi } from "vitest";

test("signedOut is Amplify's own word that this device holds no session, so signed-out is pushed without a read", () => {
  const observer = { session: vi.fn(), invalidate: vi.fn() };

  handleAuthEvent(observer, { payload: { event: "signedOut" } });

  expect(observer.session.mock.calls).toEqual([[{ status: "signed-out" }]]);
  expect(observer.invalidate.mock.calls).toEqual([]);
});

test.each([
  "signedIn",
  "tokenRefresh",
  "signInWithRedirect",
  "signInWithRedirect_failure",
])("%s asks for a read", (event) => {
  const observer = { session: vi.fn(), invalidate: vi.fn() };

  handleAuthEvent(observer, { payload: { event } });

  expect(observer.session.mock.calls).toEqual([]);
  expect(observer.invalidate.mock.calls).toEqual([[]]);
});

test("a refresh that failed asks for a read only when Amplify cleared its tokens for it", () => {
  const observer = { session: vi.fn(), invalidate: vi.fn() };
  const event = "tokenRefresh_failure";
  const unreachable = { event, data: { error: new TypeError("offline") } };

  handleAuthEvent(observer, { payload: unreachable });

  expect(observer.invalidate.mock.calls).toEqual([]);

  const error = Object.assign(new Error("refused"), {
    name: "NotAuthorizedException",
  });

  const refused = { event, data: { error } };

  handleAuthEvent(observer, { payload: refused });

  expect(observer.invalidate.mock.calls).toEqual([[]]);
});
