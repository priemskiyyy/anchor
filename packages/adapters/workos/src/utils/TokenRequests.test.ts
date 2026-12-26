import type { WorkosUserLike } from "src/types/WorkosUserLike";
import { getSessionContext } from "src/utils/getSessionContext";
import { TokenRequests } from "src/utils/TokenRequests";
import { expect, test, vi } from "vitest";

const ADA: WorkosUserLike = {
  id: "user_ada",
  email: "ada@example.com",
  emailVerified: true,
  firstName: "Ada",
  lastName: null,
  profilePictureUrl: null,
};

const REFRESH = { organizationId: null, impersonator: null };

const session = {
  principal: { authority: "workos", subject: "user_ada", tenant: null },
  context: getSessionContext(REFRESH),
};

const start = () => {
  const held: { user: WorkosUserLike | null } = { user: null };
  const signOut = vi.fn(async () => {});
  const onStaleSettled = vi.fn();

  let settle: (user: WorkosUserLike | null) => void = () => {};

  const requests = new TokenRequests({
    sdk: {
      getUser: () => held.user,
      getAccessToken: () =>
        new Promise<string>((resolve) => {
          settle = (user) => {
            held.user = user;
            resolve("access.late");
          };
        }),
      signOut,
    },
    refreshes: {
      handleRefresh: vi.fn(),
      handleRefreshFailure: vi.fn(),
      getLatestRefresh: () => REFRESH,
      subscribe: vi.fn(),
    },
    onStaleSettled,
  });

  return {
    requests,
    signOut,
    onStaleSettled,
    settle: (user: WorkosUserLike | null) => settle(user),
  };
};

test("a late request that brings the ended session back signs it out again and asks for a look", async () => {
  const { requests, signOut, onStaleSettled, settle } = start();
  const late = requests.request({ forceRefresh: true });

  requests.noteEnded(session);
  settle(ADA);
  await late;

  expect(signOut).toHaveBeenCalledTimes(1);
  expect(onStaleSettled).toHaveBeenCalledTimes(1);
});

test("a late request that brings nobody back signs nobody out, and still asks for a look", async () => {
  const { requests, signOut, onStaleSettled, settle } = start();
  const late = requests.request({ forceRefresh: true });

  requests.noteEnded(session);
  settle(null);
  await late;

  expect(signOut).not.toHaveBeenCalled();
  expect(onStaleSettled).toHaveBeenCalledTimes(1);
});

test("a request of a session that goes on asks for nothing", async () => {
  const { requests, signOut, onStaleSettled, settle } = start();
  const token = requests.request({ forceRefresh: true });

  settle(ADA);
  await token;

  expect(signOut).not.toHaveBeenCalled();
  expect(onStaleSettled).not.toHaveBeenCalled();
});
