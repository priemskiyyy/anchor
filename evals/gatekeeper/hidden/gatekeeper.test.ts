import { createSession } from "src/createSession";
import { fromGatekeeper } from "src/fromGatekeeper";
import { Gatekeeper } from "src/gatekeeper";
import type { Cashier } from "src/gatekeeper";
import { expect, test } from "vitest";
import type { Anchor } from "@priemskiyyy/anchor";

const ada: Cashier = { id: "ada", name: "Ada", shop: "north" };
const bob: Cashier = { id: "bob", name: "Bob", shop: "north" };

const createTill = (cashier: Cashier | null) => {
  const server = {
    cashier,
    isDown: false,
    left: Array<string>(),
    mint: async (id: string) => `token of ${id}`,
  };

  const demand = () => {
    if (!server.isDown) {
      return;
    }

    throw new Error("no connection");
  };

  const client = new Gatekeeper({
    server: {
      whoAmI: async () => {
        demand();

        return server.cashier;
      },
      mint: (id) => server.mint(id),
      leave: async (id) => {
        demand();
        server.left.push(id);
        server.cashier = null;
      },
    },
  });

  return { server, client, anchor: createSession({ client }) };
};

const getSession = <TUser, TNative, TProfile extends string>(
  anchor: Anchor<TUser, TNative, TProfile>,
) => {
  const state = anchor.session.get();

  if (state.status !== "signed-in") {
    throw new Error(`Nobody is signed in: ${state.status}.`);
  }

  return state.session;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test("the cashier of the till is signed in, and nobody is when nobody is there", async () => {
  const till = createTill(ada);

  expect(till.anchor.session.get()).toEqual({ status: "initializing" });
  await till.anchor.start();

  expect(getSession(till.anchor)).toMatchObject({
    principal: { authority: "https://gatekeeper.example.com", subject: "ada" },
    user: ada,
  });
  await expect(getSession(till.anchor).getToken("api")).resolves.toMatchObject({
    value: "token of ada",
  });

  const empty = createTill(null);

  await empty.anchor.start();

  expect(empty.anchor.session.get()).toEqual({ status: "signed-out" });
});

test("a server that cannot be reached signs nobody out", async () => {
  const { server, anchor } = createTill(ada);

  server.isDown = true;
  await anchor.start();

  expect(anchor.session.get().status).toBe("unavailable");

  server.isDown = false;
  await anchor.sync();

  expect(getSession(anchor).principal.subject).toBe("ada");
});

test("another cashier who takes the till has a session of their own", async () => {
  const { server, client, anchor } = createTill(ada);

  await anchor.start();

  const { key } = getSession(anchor);

  server.cashier = bob;
  client.takeOver(bob);
  await settle();

  expect(getSession(anchor).user).toEqual(bob);
  expect(getSession(anchor).key).not.toBe(key);
});

test("the same cashier in another shop has another session", async () => {
  const { server, client, anchor } = createTill(ada);
  const south = { ...ada, shop: "south" };

  await anchor.start();

  const { key } = getSession(anchor);

  server.cashier = south;
  client.takeOver(south);
  await settle();

  expect(getSession(anchor).user).toEqual(south);
  expect(getSession(anchor).key).not.toBe(key);
});

test("a token and a sign-out for a cashier who left the till are refused", async () => {
  const { server, client, anchor } = createTill(ada);

  await anchor.start();

  const { principal } = getSession(anchor);
  const adapter = fromGatekeeper({ client });
  const { signal } = new AbortController();

  // As in the moment before Anchor hears of it.
  const opened = adapter.open({ session: () => {}, invalidate: () => {} });
  const answer = await opened.read({ signal });

  if (answer.status !== "signed-in") {
    throw new Error("Nobody is signed in.");
  }

  const session = { principal, context: answer.context };

  server.cashier = bob;
  client.takeOver(bob);

  await expect(
    (async () =>
      opened.getToken?.({
        profile: "api",
        forceRefresh: false,
        session,
        signal,
      }))(),
  ).rejects.toMatchObject({ code: "SESSION_CHANGED" });

  await (async () => opened.end?.({ session, signal }))().catch(() => {});

  expect(server.left).toEqual([]);
});

test("a cashier who takes the till while a token is minted does not hand theirs over", async () => {
  const { server, client } = createTill(ada);

  await client.refresh();

  const opened = fromGatekeeper({ client }).open({
    session: () => {},
    invalidate: () => {},
  });

  const { signal } = new AbortController();
  const answer = await opened.read({ signal });

  if (answer.status !== "signed-in") {
    throw new Error("Nobody is signed in.");
  }

  server.mint = async (id) => {
    server.cashier = bob;
    client.takeOver(bob);

    return `token of ${id}`;
  };

  const minted = await (async () =>
    opened.getToken?.({
      profile: "api",
      forceRefresh: false,
      session: { principal: answer.principal, context: answer.context },
      signal,
    }))().then(
    (token) => token?.value,
    () => "refused",
  );

  expect(["refused", "token of ada"]).toContain(minted);
});

test("a sign-out that Gatekeeper could not do is not called one", async () => {
  const { server, client, anchor } = createTill(ada);

  await anchor.start();
  server.isDown = true;

  const ended = await getSession(anchor)
    .end()
    .then(
      ({ local }) => local,
      () => "refused",
    );

  expect(client.cashier).toEqual(ada);
  expect(ended).not.toBe("completed");
  expect(anchor.session.get().status).toBe("signed-in");
});

test("a sign-out ends the session, and dispose leaves nothing at the client", async () => {
  const { server, client, anchor } = createTill(ada);

  expect(client.listenerCount).toBe(0);
  await anchor.start();
  await expect(getSession(anchor).end()).resolves.toMatchObject({
    local: "completed",
  });

  expect(anchor.session.get()).toEqual({ status: "signed-out" });
  expect(server.left).toEqual(["ada"]);

  anchor.dispose();

  expect(client.listenerCount).toBe(0);
});
