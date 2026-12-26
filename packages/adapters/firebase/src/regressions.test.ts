import { Anchor } from "@priemskiyyy/anchor";
import { deleteApp, initializeApp } from "firebase/app";
import {
  inMemoryPersistence,
  initializeAuth,
  signInAnonymously,
} from "firebase/auth";
import { firebase } from "src/firebase";
import { expect, test, vi } from "vitest";

// Firebase takes fetch as it loads, so its endpoints are answered in-process before the imports.
vi.hoisted(() => {
  const encodeSegment = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const { pathname } = new URL(
      input instanceof Request ? input.url : String(input),
    );

    if (pathname.endsWith("accounts:lookup")) {
      return Response.json({ users: [{ localId: "ada" }] });
    }

    const issuedAt = Math.floor(Date.now() / 1000);

    return Response.json({
      idToken: [
        encodeSegment({ alg: "RS256", kid: "anchor" }),
        encodeSegment({ sub: "ada", iat: issuedAt, exp: issuedAt + 3600 }),
        "signature",
      ].join("."),
      refreshToken: "refresh.ada",
      expiresIn: "3600",
      localId: "ada",
    });
  });
});

const unhandled = vi.hoisted(() => {
  const errors: unknown[] = [];

  // Vitest would fail the run for these on its own, so the test takes them for itself while it runs.
  const collect = () => {
    const listeners = process.listeners("unhandledRejection");

    const handle = (error: unknown) => {
      errors.push(error);
    };

    process.removeAllListeners("unhandledRejection");
    process.on("unhandledRejection", handle);

    return () => {
      process.removeListener("unhandledRejection", handle);

      for (const listener of listeners) {
        process.on("unhandledRejection", listener);
      }
    };
  };

  return { errors, collect };
});

test("a user mapper that throws makes the first state unavailable and nothing else: no unhandled rejection reaches the host", async () => {
  const app = initializeApp(
    { apiKey: "anchor-demo-key", projectId: "anchor-demo" },
    "anchor-hunt",
  );

  const auth = initializeAuth(app, { persistence: inMemoryPersistence });

  await signInAnonymously(auth);

  const anchor = new Anchor({
    adapter: firebase({
      sdk: auth,
      user: () => {
        throw new TypeError("The user cannot be mapped.");
      },
    }),
  });

  const stop = unhandled.collect();

  await anchor.start();
  await new Promise((resolve) => setTimeout(resolve, 20));
  stop();

  expect(anchor.session.get()).toMatchObject({
    status: "unavailable",
    error: { code: "READ_FAILED" },
  });

  anchor.dispose();
  await deleteApp(app);

  expect(
    unhandled.errors,
    "Firebase rethrows what a new listener's first call throws, and Node ends the process for it",
  ).toEqual([]);
});
