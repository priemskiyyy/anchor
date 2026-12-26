// @vitest-environment jsdom
import { TextDecoder, TextEncoder } from "node:util";
import { Anchor } from "@priemskiyyy/anchor";
import type { AuthOptions } from "next-auth";
import * as nextAuth from "next-auth/react";
import { authjs } from "src/authjs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type ServerOptions = {
  /** Adds the user id to the client session, as the README's session callback does. */
  addsUserId?: boolean;
  /** The session callback answers fields of its own instead of the user. */
  dropsUser?: boolean;
  /** The server fails every session request with a 500. */
  failsSessions?: boolean;
  /** The sign-out reaches the server without its CSRF cookie. */
  losesCsrfCookie?: boolean;
};

type ServerResponse = {
  status: (code: number) => ServerResponse;
  setHeader: (name: string, value: string | string[]) => ServerResponse;
  getHeader: (name: string) => string | string[] | undefined;
  json: (body: unknown) => ServerResponse;
  send: (body: unknown) => ServerResponse;
  end: () => ServerResponse;
};

// jose, which the next-auth server encrypts its session cookie with, checks for Node's Uint8Array, which Vitest's jsdom environment replaces with jsdom's.
beforeEach(() => {
  vi.stubGlobal(
    "Uint8Array",
    Object.getPrototypeOf(Buffer.prototype).constructor,
  );
  vi.stubGlobal("TextEncoder", TextEncoder);
  vi.stubGlobal("TextDecoder", TextDecoder);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const updateCookies = (cookies: Map<string, string>, header: unknown) => {
  for (const cookie of [header ?? []].flat()) {
    const [pair = "", ...attributes] = String(cookie).split(";");
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator);

    if (attributes.some((attribute) => /^\s*max-age=0$/i.test(attribute))) {
      cookies.delete(name);
    } else {
      cookies.set(name, pair.slice(separator + 1));
    }
  }
};

// The real next-auth server answers every request the real client makes, in-process, with the cookies a browser would keep.
const serveNextAuth = async ({
  addsUserId = true,
  dropsUser = false,
  failsSessions = false,
  losesCsrfCookie = false,
}: ServerOptions = {}) => {
  const { default: NextAuth } = await import("next-auth");

  const { default: Credentials } =
    await import("next-auth/providers/credentials");

  const cookies = new Map<string, string>();

  const options: AuthOptions = {
    secret: "anchor-authjs-sdk-test-secret-0123456789",
    session: { strategy: "jwt" },
    logger: { error: () => {}, warn: () => {}, debug: () => {} },
    providers: [
      Credentials({
        credentials: { username: {} },
        authorize: async (credentials) =>
          credentials?.username === undefined
            ? null
            : {
                id: `user_${credentials.username}`,
                name: credentials.username,
                email: `${credentials.username}@example.com`,
              },
      }),
    ],
    callbacks: {
      session: ({ session, token }) => {
        if (dropsUser) {
          return { expires: session.expires, userId: token.sub };
        }

        if (!addsUserId) {
          return session;
        }

        const user = { ...session.user, id: token.sub ?? "" };

        return { ...session, user };
      },
    },
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input), location.origin);
    const action = url.pathname.replace(/^\/api\/auth\/?/, "");

    if (action === "session" && failsSessions) {
      return Response.json(
        { message: "Internal Server Error" },
        { status: 500 },
      );
    }

    const sent = new Map(cookies);

    if (action === "signout" && losesCsrfCookie) {
      sent.delete("next-auth.csrf-token");
    }

    const headers = new Map<string, string | string[]>();
    let status = 200;
    let body = "";

    const response: ServerResponse = {
      status: (code) => {
        status = code;

        return response;
      },
      setHeader: (name, value) => {
        headers.set(name.toLowerCase(), value);

        return response;
      },
      getHeader: (name) => headers.get(name.toLowerCase()),
      json: (value) => {
        body = JSON.stringify(value);

        return response;
      },
      send: (value) => {
        body = typeof value === "string" ? value : JSON.stringify(value);

        return response;
      },
      end: () => response,
    };

    const request = {
      method: (init?.method ?? "GET").toUpperCase(),
      query: {
        nextauth: action.split("/"),
        ...Object.fromEntries(url.searchParams),
      },
      body:
        init?.body === undefined
          ? undefined
          : Object.fromEntries(new URLSearchParams(String(init.body))),
      cookies: Object.fromEntries(
        [...sent].map(([name, value]) => [name, decodeURIComponent(value)]),
      ),
      headers: { host: location.host },
    };

    // @ts-expect-error NextAuth's pages handler is typed for Next's whole request and response, of which it reads only what is given here.
    await NextAuth(request, response, options);
    updateCookies(cookies, headers.get("set-cookie"));

    return new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    });
  });

  return cookies;
};

test("a session whose callback answers no user is refused as outside the contract, never answered as signed out", async () => {
  await serveNextAuth({ dropsUser: true });
  await nextAuth.signIn("credentials", { username: "ada", redirect: false });

  await expect(
    nextAuth.getSession({ broadcast: false }),
  ).resolves.toMatchObject({ userId: "user_ada" });

  const anchor = new Anchor({ adapter: authjs({ sdk: nextAuth }) });

  await anchor.start();

  const state = anchor.session.get();

  anchor.dispose();

  expect(
    state,
    "the server answered a session, so only its missing id is wrong",
  ).toMatchObject({
    status: "unavailable",
    error: { code: "INVALID_ANSWER" },
  });
});
