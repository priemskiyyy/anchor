import { createFakeSupabase } from "src/fakeSupabase.fixture";
import { signOutSession } from "src/utils/signOutSession";
import { expect, test, vi } from "vitest";

const request = (subject: string) => ({
  session: {
    principal: { authority: "supabase", subject, tenant: null },
    context: null,
  },
  signal: new AbortController().signal,
});

test("the session's own user is signed out with the local scope, remotely and locally", async () => {
  const fake = createFakeSupabase();

  fake.signIn("ada");

  await expect(signOutSession(fake.sdk, request("ada"))).resolves.toEqual({
    local: "completed",
    remote: "completed",
    navigation: null,
  });
  expect(fake.signOuts).toEqual([{ scope: "local" }]);
  expect(fake.current()).toBe(null);
});

test("another session is never signed out: the ending does not apply", async () => {
  const fake = createFakeSupabase();

  fake.signIn("grace");

  await expect(signOutSession(fake.sdk, request("ada"))).resolves.toEqual({
    local: "not-applicable",
    remote: "not-applicable",
    navigation: null,
  });
  expect(fake.signOuts).toEqual([]);
});

const FAILURE = { name: "AuthRetryableFetchError", message: "fetch failed" };

const UNKNOWN_REMOTE = {
  local: "completed",
  remote: "unknown",
  navigation: null,
};

test("a sign-out supabase-js answers with an error has ended here once it holds nobody", async () => {
  const fake = createFakeSupabase();

  fake.signIn("ada");
  fake.failures.signOut = FAILURE;

  await expect(signOutSession(fake.sdk, request("ada"))).resolves.toEqual(
    UNKNOWN_REMOTE,
  );
  expect(fake.current()).toBe(null);
});

test("a sign-out that throws after supabase-js dropped the session has ended here, even when somebody else has signed in since", async () => {
  const fake = createFakeSupabase();

  fake.signIn("ada");
  vi.spyOn(fake.sdk.auth, "signOut").mockImplementation(async () => {
    fake.switchSilently("grace");

    throw FAILURE;
  });

  await expect(signOutSession(fake.sdk, request("ada"))).resolves.toEqual(
    UNKNOWN_REMOTE,
  );
});

test("a sign-out that fails while supabase-js holds the session is thrown as it is", async () => {
  const fake = createFakeSupabase();

  fake.signIn("ada");
  vi.spyOn(fake.sdk.auth, "signOut").mockResolvedValue({ error: FAILURE });

  await expect(signOutSession(fake.sdk, request("ada"))).rejects.toBe(FAILURE);
});

test("a sign-out that fails is thrown as it is when supabase-js cannot say whom it holds", async () => {
  const fake = createFakeSupabase();

  fake.signIn("ada");
  vi.spyOn(fake.sdk.auth, "signOut").mockImplementation(async () => {
    fake.failures.read = new Error("The storage cannot be read.");

    return { error: FAILURE };
  });

  await expect(signOutSession(fake.sdk, request("ada"))).rejects.toBe(FAILURE);
});
