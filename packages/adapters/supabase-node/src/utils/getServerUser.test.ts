import { getServerUser } from "src/utils/getServerUser";
import { expect, test } from "vitest";

const createError = (name: string, code: string) =>
  Object.assign(new Error("refused"), { name, code });

// A client created with `throwOnError`.
const createThrowingClient = (error: unknown) => ({
  auth: {
    getUser: () => Promise.reject(error),
  },
});

test("a refusal that is thrown says that nobody is signed in, as one that is answered does", async () => {
  const error = createError("AuthApiError", "refresh_token_not_found");

  await expect(getServerUser(createThrowingClient(error))).resolves.toBe(null);
  await expect(
    getServerUser({
      auth: { getUser: async () => ({ data: { user: null }, error }) },
    }),
  ).resolves.toBe(null);
});

test("a failure that is thrown says nothing about the session, so it is thrown on", async () => {
  const error = createError("AuthRetryableFetchError", "");
  const stranger = "no error at all";

  await expect(getServerUser(createThrowingClient(error))).rejects.toBe(error);
  await expect(getServerUser(createThrowingClient(stranger))).rejects.toBe(
    stranger,
  );
});
