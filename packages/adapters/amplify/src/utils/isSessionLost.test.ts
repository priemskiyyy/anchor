import { isSessionLost } from "src/utils/isSessionLost";
import { expect, test } from "vitest";

const createPayload = (data?: unknown) => ({
  event: "tokenRefresh_failure",
  data,
});

const createFailure = (name: string) =>
  createPayload({ error: Object.assign(new Error("refused"), { name }) });

test("a refresh Cognito refused lost the session, because Amplify cleared its tokens", () => {
  expect(isSessionLost(createFailure("NotAuthorizedException"))).toBe(true);
  expect(isSessionLost(createFailure("TokenRevokedException"))).toBe(true);
});

test("a refresh that failed for any other reason, or without saying why, lost nothing", () => {
  expect(isSessionLost(createFailure("NetworkError"))).toBe(false);
  expect(isSessionLost(createFailure("toString"))).toBe(false);
  expect(isSessionLost(createPayload({}))).toBe(false);
  expect(isSessionLost(createPayload())).toBe(false);
  expect(isSessionLost(createPayload(null))).toBe(false);
  expect(isSessionLost({ event: "tokenRefresh_failure" })).toBe(false);
});
