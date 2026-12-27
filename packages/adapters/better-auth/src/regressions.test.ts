import { expo } from "@better-auth/expo";
import { expoClient } from "@better-auth/expo/client";
import { Anchor } from "@priemskiyyy/anchor";
import type { SessionState } from "@priemskiyyy/anchor";
import { betterAuth as createAuthServer } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuthClient } from "better-auth/client";
import { betterAuth } from "src/betterAuth";
import { createFakeBetterAuthClient } from "src/fakeBetterAuthClient.fixture";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  AppState: { addEventListener: () => ({ remove: () => {} }) },
}));

vi.mock("expo-constants", () => ({ default: { expoConfig: {} } }));

vi.mock("expo-linking", () => ({
  createURL: (path: string) => `anchor://${path}`,
}));

vi.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
}));

const BASE_URL = "http://localhost:3000";

const wait = (milliseconds: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const getUrl = (input: string | URL | Request) =>
  input instanceof Request ? input.url : String(input);

const getStatus = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
) => state.status;

// A browser: a cookie jar beside the real client, and a network whose session route can be slowed or cut.
const createBrowser = () => {
  const server = createAuthServer({
    baseURL: BASE_URL,
    secret: "anchor-better-auth-hunt-test-secret-0123456789",
    database: memoryAdapter({ user: [], session: [], account: [] }),
    emailAndPassword: { enabled: true },
    logger: { disabled: true },
  });

  const cookies = new Map<string, string>();
  const network = { online: true, delay: 0, sessions: 0 };

  const client = createAuthClient({
    baseURL: BASE_URL,
    fetchOptions: {
      customFetchImpl: async (input, init) => {
        if (getUrl(input).includes("/get-session")) {
          network.sessions += 1;
          await wait(network.delay);

          if (!network.online) {
            throw new TypeError("Failed to fetch");
          }
        }

        const headers = new Headers(init?.headers);

        headers.set("origin", BASE_URL);
        headers.set(
          "cookie",
          [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
        );

        const response = await server.handler(
          new Request(input, { ...init, headers }),
        );

        for (const cookie of response.headers.getSetCookie()) {
          const [pair = "", ...attributes] = cookie.split(";");
          const separator = pair.indexOf("=");
          const name = pair.slice(0, separator);

          if (attributes.some((value) => /^\s*max-age=0$/i.test(value))) {
            cookies.delete(name);
          } else {
            cookies.set(name, pair.slice(separator + 1));
          }
        }

        return response;
      },
    },
  });

  return { client, network };
};

const signUp = (
  client: ReturnType<typeof createBrowser>["client"],
  name = "ada",
) =>
  client.signUp.email({
    email: `${name}@example.com`,
    password: "correct-horse-battery-staple",
    name,
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

test("with a confirmation timeout, an ended session is not answered again while the client's own fetch after the sign-out is in flight", async () => {
  const { client, network } = createBrowser();

  const anchor = new Anchor({
    adapter: betterAuth({ sdk: client, confirmation: { timeout: 50 } }),
  });

  await anchor.start();
  await signUp(client);
  await expect.poll(() => getStatus(anchor.session.get())).toBe("signed-in");

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Expected a session.");
  }

  network.delay = 200;

  const { local } = await state.session.end();
  const seen: string[] = [];

  anchor.session.subscribe(() => seen.push(anchor.session.get().status));

  expect(local).toBe("completed");
  expect(anchor.session.get().status).toBe("signed-out");
  await wait(500);
  anchor.dispose();

  expect(
    seen,
    "the sign-out completed, so nothing may show the ended session as signed in again",
  ).toEqual([]);
});

test("a sync() that cannot reach the server after a completed end() does not answer the ended session", async () => {
  const { client, network } = createBrowser();
  const anchor = new Anchor({ adapter: betterAuth({ sdk: client }) });

  await anchor.start();
  await signUp(client);
  await expect.poll(() => getStatus(anchor.session.get())).toBe("signed-in");

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Expected a session.");
  }

  network.delay = 20;

  const ending = state.session.end();

  await expect(ending).resolves.toMatchObject({
    local: "completed",
    remote: "completed",
  });
  network.online = false;
  await anchor.sync().catch(() => {});
  anchor.dispose();

  expect(
    anchor.session.get().status,
    "the atom keeps the ended session when its fetch fails, and the read answers it as held",
  ).toBe("signed-out");
});

test("on React Native, a session fetch that lands after a sign-out the server never got does not bring the ended session back", async () => {
  vi.stubGlobal("window", globalThis);

  const server = createAuthServer({
    baseURL: BASE_URL,
    secret: "anchor-better-auth-hunt-test-secret-0123456789",
    database: memoryAdapter({ user: [], session: [], account: [] }),
    emailAndPassword: { enabled: true },
    trustedOrigins: ["anchor://"],
    plugins: [expo()],
    logger: { disabled: true },
  });

  const items = new Map<string, string>();
  const network = { delay: 0, dropSignOut: false };

  const client = createAuthClient({
    baseURL: BASE_URL,
    plugins: [
      expoClient({
        scheme: "anchor",
        storagePrefix: "anchor",
        storage: {
          getItem: (key: string) => items.get(key) ?? null,
          getItemAsync: async (key: string) => items.get(key) ?? null,
          setItem: (key: string, value: string) => {
            items.set(key, value);
          },
          setItemAsync: async (key: string, value: string) => {
            items.set(key, value);
          },
        },
      }),
    ],
    fetchOptions: {
      customFetchImpl: async (input, init) => {
        if (getUrl(input).includes("/sign-out") && network.dropSignOut) {
          throw new TypeError("Network request failed");
        }

        if (getUrl(input).includes("/get-session")) {
          await wait(network.delay);
        }

        return server.handler(new Request(input, init));
      },
    },
  });

  const anchor = new Anchor({ adapter: betterAuth({ sdk: client }) });

  await anchor.start();
  await client.signUp.email({
    email: "grace@example.com",
    password: "correct-horse-battery-staple",
    name: "Grace",
  });
  await expect.poll(() => getStatus(anchor.session.get())).toBe("signed-in");

  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error("Expected a session.");
  }

  // The server answers the end's own refresh after its two seconds budget, and the sign-out request is lost.
  network.delay = 2_500;
  network.dropSignOut = true;

  await expect(state.session.end()).resolves.toEqual({
    local: "completed",
    remote: "unknown",
    navigation: null,
  });
  expect(anchor.session.get().status).toBe("signed-out");
  await wait(1_000);
  anchor.dispose();

  expect(
    anchor.session.get().status,
    "the end completed on the device, so the fetch it left behind may not sign the user in again",
  ).toBe("signed-out");
}, 10_000);

test("a read that timed out leaves no listener on the atom when a newer fetch replaces its own", async () => {
  const fake = createFakeBetterAuthClient();

  fake.holdFetches();

  const anchor = new Anchor({
    adapter: betterAuth({ sdk: fake.sdk }),
    timeout: 20,
  });

  await anchor.start();

  expect(anchor.session.get().status).toBe("unavailable");

  // A focus or poll fetch replaces the hung one, which resolves the read's refetch().
  fake.refetch();
  await wait(20);
  anchor.dispose();

  expect(
    fake.listeners.size,
    "the read's signal aborted before it listened, so its abort listener never runs",
  ).toBe(0);
});

test("a user mapper that throws does not become a session error of the application's own client", async () => {
  const { client } = createBrowser();
  const errors: unknown[] = [];

  const anchor = new Anchor({
    adapter: betterAuth({
      sdk: client,
      user: ({ image }) => {
        if (typeof image !== "string") {
          throw new TypeError("This application expected a picture.");
        }

        return { image };
      },
    }),
  });

  await anchor.start();

  // The application's own subscription, as useSession() holds one.
  client.$store.atoms.session?.subscribe(({ error }: { error: unknown }) => {
    if (error === null) {
      return;
    }

    errors.push(error);
  });
  await signUp(client);
  await expect
    .poll(async () => (await client.getSession()).data?.user.email)
    .toBe("ada@example.com");
  await wait(100);
  anchor.dispose();

  expect(
    errors,
    "the mapper threw inside the atom's set(), which Better Auth catches as a failed session fetch",
  ).toEqual([]);
});

test("the next person, whom the mapper cannot map, takes the one before off the screen, and nothing is fetched for it again and again", async () => {
  const { client, network } = createBrowser();

  const anchor = new Anchor({
    adapter: betterAuth({
      sdk: client,
      user: ({ email }) => {
        if (email.startsWith("grace")) {
          throw new TypeError("This application cannot map Grace.");
        }

        return { email };
      },
    }),
  });

  await anchor.start();
  await signUp(client);
  await expect.poll(() => getStatus(anchor.session.get())).toBe("signed-in");
  await signUp(client, "grace");
  await expect
    .poll(async () => (await client.getSession()).data?.user.email)
    .toBe("grace@example.com");
  await wait(100);

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: {
      code: "READ_FAILED",
      cause: { message: "This application cannot map Grace." },
    },
  });

  const { sessions } = network;

  await wait(200);

  expect(network.sessions).toBe(sessions);

  anchor.dispose();
});
