import { createFakeSupabase } from "src/fakeSupabase.fixture";
import { holdsSession } from "src/utils/holdsSession";
import { expect, test } from "vitest";

const ada = {
  principal: { authority: "supabase", subject: "ada", tenant: null },
  context: null,
};

test("a client holds the session of its own user, and nobody else's", async () => {
  const fake = createFakeSupabase();

  await expect(holdsSession(fake.sdk, ada)).resolves.toBe(false);

  fake.signIn("ada");

  await expect(holdsSession(fake.sdk, ada)).resolves.toBe(true);

  fake.signIn("grace");

  await expect(holdsSession(fake.sdk, ada)).resolves.toBe(false);
});

test("a client that cannot say whom it holds counts as holding the session", async () => {
  const fake = createFakeSupabase();

  fake.failures.read = new Error("The storage cannot be read.");

  await expect(holdsSession(fake.sdk, ada)).resolves.toBe(true);
});
