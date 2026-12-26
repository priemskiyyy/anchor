import type { OidcUserLike } from "src/types/OidcUserLike";
import { UserRenewals } from "src/utils/UserRenewals";
import { expect, test, vi } from "vitest";

const ISSUER = "https://id.example.com";

const createUser = (sub: string, token: string): OidcUserLike => ({
  access_token: token,
  token_type: "Bearer",
  profile: { iss: ISSUER, sub },
});

const createSession = (subject: string) => ({
  principal: { authority: ISSUER, subject, tenant: null },
  context: null,
});

const wait = () => new Promise((resolve) => setTimeout(resolve, 5));

const start = () => {
  const stored: { user: OidcUserLike | null } = { user: null };
  const waiting: ((user: OidcUserLike | null) => void)[] = [];
  const onStaleSettled = vi.fn();

  const removeUser = vi.fn(async () => {
    stored.user = null;
  });

  const storeUser = vi.fn(async (user: OidcUserLike) => {
    stored.user = user;
  });

  const signinSilent = vi.fn(
    () =>
      new Promise<OidcUserLike | null>((resolve) => {
        waiting.push(resolve);
      }),
  );

  const renewals = new UserRenewals({
    sdk: {
      events: {
        addUserLoaded: vi.fn(),
        addUserUnloaded: vi.fn(),
        addUserSignedOut: vi.fn(),
      },
      settings: { client_id: "anchor-client", extraQueryParams: {} },
      metadataService: { getEndSessionEndpoint: vi.fn() },
      getUser: async () => stored.user,
      signinSilent,
      removeUser,
      storeUser,
    },
    onStaleSettled,
  });

  return {
    stored,
    waiting,
    onStaleSettled,
    removeUser,
    storeUser,
    signinSilent,
    renewals,
  };
};

test("a login after the ending never shares the renewal of the ended session, which brings a token of the old login", async () => {
  const { renewals, signinSilent, waiting } = start();

  renewals.renew().catch(() => {});
  renewals.noteEnded(createSession("ada"));

  const renewed = renewals.renew();

  expect(signinSilent).toHaveBeenCalledTimes(2);

  const user = createUser("ada", "access.new");

  waiting[1]?.(user);

  await expect(renewed).resolves.toBe(user);
});

test("whoever was stored after a late renewal is neither removed nor replaced", async () => {
  const { renewals, stored, waiting, removeUser, storeUser } = start();
  const grace = createUser("grace", "access.grace");

  renewals.renew().catch(() => {});
  renewals.noteEnded(createSession("ada"));
  stored.user = grace;
  waiting[0]?.(createUser("ada", "access.late"));
  await wait();

  expect(removeUser).not.toHaveBeenCalled();
  expect(storeUser).not.toHaveBeenCalled();
  expect(stored.user).toBe(grace);
});

test("a renewal stays the one of the session that ended first, also when the next session ends", async () => {
  const { renewals, stored, waiting } = start();
  const late = createUser("ada", "access.late");
  const handleUser = vi.fn();

  renewals.renew().catch(() => {});
  renewals.noteEnded(createSession("ada"));
  renewals.noteEnded(createSession("grace"));

  // As oidc-client-ts does it: stored, told, and then the renewal ends.
  stored.user = late;
  renewals.admit(late, handleUser);
  waiting[0]?.(late);
  await wait();

  expect(handleUser).not.toHaveBeenCalled();
  expect(stored.user).toBe(null);
});

test("a user who could not be removed again is looked at, never left to chance", async () => {
  const { renewals, stored, waiting, removeUser, onStaleSettled } = start();
  const late = createUser("ada", "access.late");

  removeUser.mockRejectedValue(new Error("The store is blocked."));
  renewals.renew().catch(() => {});
  renewals.noteEnded(createSession("ada"));
  stored.user = late;
  waiting[0]?.(late);
  await wait();

  expect(onStaleSettled).toHaveBeenCalledTimes(1);
});
