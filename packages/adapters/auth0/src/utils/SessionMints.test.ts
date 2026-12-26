import { SessionMints } from "src/utils/SessionMints";
import { expect, test, vi } from "vitest";

const session = {
  principal: {
    authority: "https://demo.auth0.com/",
    subject: "ada",
    tenant: null,
  },
  context: '[null,"sid_1"]',
};

const LATE = { sub: "ada", sid: "sid_1", __raw: "id.late" };

const NEW = { ...LATE, __raw: "id.new" };

const wait = () => new Promise((resolve) => setTimeout(resolve, 5));

const start = (getIdTokenClaims: () => Promise<object | undefined>) => {
  const logout = vi.fn(async () => {});
  const onSessionLost = vi.fn();

  const mints = new SessionMints({
    sdk: { getIdTokenClaims, getTokenSilently: vi.fn(), logout },
    onSessionLost,
  });

  return { logout, onSessionLost, mints };
};

test("a read that saw the late response itself saw no login, so the response is undone and told", async () => {
  const { logout, onSessionLost, mints } = start(async () => LATE);

  await mints.run(session, async () => {
    mints.noteEnded();
    mints.noteRead(LATE);
  });
  await wait();

  expect(logout).toHaveBeenCalledTimes(1);
  expect(onSessionLost).toHaveBeenCalledTimes(1);
});

test("a login that signed out again before the late response is no login", async () => {
  const { logout, mints } = start(async () => LATE);

  await mints.run(session, async () => {
    mints.noteEnded();
    mints.noteRead(NEW);
    mints.noteRead(undefined);
  });
  await wait();

  expect(logout).toHaveBeenCalledTimes(1);
});
