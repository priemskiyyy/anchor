import { sessionToken } from "src/sessionToken";
import { expect, test } from "vitest";

test("a profile mints the session's own token, and is frozen", () => {
  expect(sessionToken()).toEqual({ kind: "session-token" });
  expect(Object.isFrozen(sessionToken())).toBe(true);
});
