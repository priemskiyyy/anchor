import { createFakeAmplifyAuth } from "src/fakeAmplifyAuth.fixture";
import { holdsNobody } from "src/utils/holdsNobody";
import { expect, test } from "vitest";

test("only Amplify's own word proves that it holds nobody", async () => {
  const fake = createFakeAmplifyAuth();

  await expect(holdsNobody(fake.sdk)).resolves.toBe(true);

  fake.signIn("ada");

  await expect(holdsNobody(fake.sdk)).resolves.toBe(false);
  await expect(
    holdsNobody(createFakeAmplifyAuth({ configured: false }).sdk),
  ).resolves.toBe(false);
});
