import { createFakeAmplifyAuth } from "src/fakeAmplifyAuth.fixture";
import { getSignedInUser } from "src/utils/getSignedInUser";
import { expect, test } from "vitest";

test("Amplify's own word that nobody is signed in is no user, and any other failure is thrown", async () => {
  const fake = createFakeAmplifyAuth();

  await expect(getSignedInUser(fake.sdk)).resolves.toBe(null);

  fake.signIn("ada");

  await expect(getSignedInUser(fake.sdk)).resolves.toMatchObject({
    userId: "ada",
  });
  await expect(
    getSignedInUser(createFakeAmplifyAuth({ configured: false }).sdk),
  ).rejects.toMatchObject({ name: "AuthUserPoolException" });
});
