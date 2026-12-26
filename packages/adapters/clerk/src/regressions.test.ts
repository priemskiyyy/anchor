// @vitest-environment jsdom
import { randomUUID } from "node:crypto";
import { Clerk } from "@clerk/clerk-js";
import { Anchor } from "@priemskiyyy/anchor";
import type { AnchorSession, SessionState } from "@priemskiyyy/anchor";
import { clerk } from "src/clerk";
import { expect, test, vi } from "vitest";

const PUBLISHABLE_KEY = `pk_live_${Buffer.from("clerk.example.com$").toString("base64")}`;

type SessionJson = Record<string, unknown> & {
  id: string;
  last_active_token: { object: "token"; jwt: string };
};

type Outage = { removals: number };

type FrontendApiCall = { method: string; path: string; body: string };

const encodeSegment = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createJwt = (claims: object) => {
  const issuedAt = Math.floor(Date.now() / 1000);

  return [
    encodeSegment({ alg: "RS256", typ: "JWT", kid: "ins_anchor" }),
    encodeSegment({
      iss: "https://clerk.example.com",
      iat: issuedAt,
      nbf: issuedAt - 5,
      exp: issuedAt + 3600,
      ...claims,
    }),
    encodeSegment({ signature: "unverified" }),
  ].join(".");
};

// Every test gets sessions of its own, since clerk-js caches tokens by session id for the whole page.
const createSessionJson = (
  subject: string,
  fields: Record<string, unknown> = {},
): SessionJson => {
  const id = `sess_real_${randomUUID()}`;

  return {
    object: "session",
    id,
    status: "active",
    expire_at: Date.now() + 86_400_000,
    abandon_at: Date.now() + 86_400_000,
    last_active_at: Date.now(),
    last_active_organization_id: null,
    actor: null,
    tasks: null,
    user: {
      object: "user",
      id: subject,
      username: subject,
      first_name: "Ada",
      last_name: "Lovelace",
      image_url: `https://img.clerk.com/${subject}`,
      has_image: true,
      primary_email_address_id: "idn_email",
      email_addresses: [
        {
          object: "email_address",
          id: "idn_email",
          email_address: `${subject}@example.com`,
          verification: null,
          linked_to: [],
        },
      ],
      phone_numbers: [],
      web3_wallets: [],
      external_accounts: [],
      organization_memberships: [],
      created_at: 1_700_000_000_000,
      updated_at: 1_700_000_000_000,
    },
    public_user_data: { identifier: `${subject}@example.com` },
    created_at: 1_700_000_000_000,
    updated_at: 1_700_000_000_000,
    last_active_token: {
      object: "token",
      jwt: createJwt({ sub: subject, sid: id }),
    },
    ...fields,
  };
};

const respond = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

// The Frontend API is answered in-process, so the real clerk-js runs every request it makes without a network.
const answerFrontendApi = (
  initial: SessionJson[],
  outage: Outage = { removals: 0 },
) => {
  const calls: FrontendApiCall[] = [];

  const client = {
    object: "client",
    id: "client_anchor",
    sessions: initial,
    last_active_session_id: initial.at(-1)?.id ?? null,
    sign_in: null,
    sign_up: null,
    created_at: 1_700_000_000_000,
    updated_at: 1_700_000_000_000,
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const method = url.searchParams.get("_method") ?? init?.method ?? "GET";
    const [, , , , id, action] = url.pathname.split("/");

    calls.push({ method, path: url.pathname, body: String(init?.body ?? "") });

    if (url.pathname === "/v1/environment") {
      return respond({
        object: "environment",
        id: "env_anchor",
        auth_config: {},
        display_config: {},
        user_settings: {},
        organization_settings: { enabled: true },
      });
    }

    if (url.pathname === "/v1/client") {
      return respond({ response: client });
    }

    const session = client.sessions.find((held) => held.id === id);

    if (session !== undefined && action === "tokens") {
      return respond({
        object: "token",
        jwt: createJwt({
          sub: "user_ada",
          sid: session.id,
          path: url.pathname,
        }),
      });
    }

    if (session !== undefined && action === "touch") {
      const organization = new URLSearchParams(String(init?.body)).get(
        "active_organization_id",
      );

      Object.assign(session, { last_active_organization_id: organization });

      return respond({ response: session, client });
    }

    if (session !== undefined && action === "remove") {
      client.sessions = client.sessions.filter((held) => held !== session);

      return respond({ response: { ...session, status: "removed" }, client });
    }

    if (url.pathname === "/v1/client/sessions" && method === "DELETE") {
      if (outage.removals > 0) {
        outage.removals -= 1;

        return respond({ errors: [{ code: "internal_clerk_error" }] }, 500);
      }

      client.sessions = [];

      return respond({ response: client, client });
    }

    return respond({ errors: [{ code: "resource_not_found" }] }, 404);
  });

  return calls;
};

const getSignedInSession = <TUser, TProfile extends string>(
  state: SessionState<TUser, TProfile>,
): AnchorSession<TUser, TProfile> => {
  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, got ${state.status}.`);
  }

  return state.session;
};

test("a sign-out the Frontend API failed once can be asked for again", async () => {
  const outage: Outage = { removals: 1 };
  const calls = answerFrontendApi([createSessionJson("user_ada")], outage);
  const instance = new Clerk(PUBLISHABLE_KEY);

  await instance.load({ standardBrowser: false });

  const anchor = new Anchor({
    adapter: clerk({ sdk: instance }),
    timeout: 1_000,
  });

  await anchor.start();

  const session = getSignedInSession(anchor.session.get());

  await expect(session.end()).rejects.toMatchObject({ code: "END_FAILED" });
  expect(anchor.session.get().status).toBe("signed-in");
  expect(outage.removals).toBe(0);

  const again = await session.end().catch((error: unknown) => error);

  anchor.dispose();

  expect(
    {
      again,
      removals: calls.filter(({ method }) => method === "DELETE").length,
    },
    "the Frontend API is back, so the second end() must ask it rather than wait for a session clerk-js never restores",
  ).toEqual({
    again: { local: "completed", remote: "completed", navigation: null },
    removals: 2,
  });
});
