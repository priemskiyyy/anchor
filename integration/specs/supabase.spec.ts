import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { supabase } from "@priemskiyyy/anchor-supabase-node";
import { createServerClient } from "@supabase/ssr";
import { PAGE, SUPABASE } from "anchor-integration/shared/endpoints";
import {
  createSupabaseAdmin,
  editSessionCookie,
} from "anchor-integration/specs/supabaseServer";

const admin = createSupabaseAdmin();

const createEmail = () => `${randomUUID()}@example.com`;

const getState = (page: Page) => page.evaluate(() => supabaseLab.getState());

const open = async (page: Page) => {
  await page.goto("/supabase/");
  await expect
    .poll(async () => (await getState(page)).status)
    .not.toBe("initializing");
};

const signUp = async (page: Page, email = createEmail()) => {
  await open(page);
  await page.evaluate((address) => supabaseLab.signUp(address), email);

  const state = await getState(page);

  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, not ${state.status}.`);
  }

  return state;
};

const getToken = async (page: Page, forceRefresh = false) => {
  const token = await page.evaluate(
    (force) => supabaseLab.getToken(force),
    forceRefresh,
  );

  if ("code" in token) {
    throw new Error(`Expected a token, not ${token.code}.`);
  }

  return token;
};

/** Makes the browser's access token look expired, as it is an hour later. */
const expireSession = async (page: Page) => {
  const context = page.context();
  const cookies = await context.cookies(PAGE);

  const [name = "", value = ""] = editSessionCookie(
    cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
    { expires_at: 1 },
  ).split("=");

  await context.clearCookies();
  await context.addCookies([{ name, value, url: PAGE }]);
};

/** Reads what the browser would send to a server, as a server does. */
const readRequest = async (page: Page, edit = (cookie: string) => cookie) => {
  const cookies = await page.context().cookies(PAGE);

  const cookie = edit(
    cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
  );

  return getRequestSession(new Request(PAGE, { headers: { cookie } }), {
    adapter: supabase({
      sdk: (methods) =>
        createServerClient(SUPABASE, "anon", { cookies: methods }),
    }),
  });
};

test("a sign-up is a session, a reload keeps it, and a forced token is new", async ({
  page,
}) => {
  const email = createEmail();

  expect(await signUp(page, email)).toEqual({
    status: "signed-in",
    key: expect.any(String),
    principal: {
      authority: "supabase",
      subject: expect.any(String),
      tenant: null,
    },
    user: expect.objectContaining({ email }),
    guest: false,
  });

  const first = await getToken(page);

  await open(page);
  expect(await page.evaluate(() => supabaseLab.getStatuses())).toEqual([
    "initializing",
    "signed-in",
  ]);

  // Supabase's tokens count in seconds, so two of the same second are the same.
  await page.waitForTimeout(1_100);

  const forced = await getToken(page, true);

  expect(forced).toMatchObject({ kind: "access-token", scheme: "bearer" });
  expect(forced.value).not.toBe(first.value);
  expect((await admin.auth.getUser(forced.value)).data.user?.email).toBe(email);
});

test("somebody anonymous is a guest", async ({ page }) => {
  await open(page);
  await page.evaluate(() => supabaseLab.signInAnonymously());

  expect(await getState(page)).toMatchObject({
    status: "signed-in",
    guest: true,
  });
});

test("a change of the user keeps the session's key", async ({ page }) => {
  const { key } = await signUp(page);

  await page.evaluate(() => supabaseLab.rename("Ada"));

  expect(await getState(page)).toMatchObject({
    key,
    user: { user_metadata: { name: "Ada" } },
  });
});

test("ending ends this login on the server and leaves the other device alone", async ({
  browser,
  page,
}) => {
  const email = createEmail();

  await signUp(page, email);

  const device = await (await browser.newContext()).newPage();

  await open(device);
  await device.evaluate((address) => supabaseLab.signIn(address), email);

  const token = await getToken(page);

  expect(await page.evaluate(() => supabaseLab.end())).toEqual({
    local: "completed",
    remote: "completed",
    navigation: null,
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });
  expect((await admin.auth.getUser(token.value)).error).not.toBeNull();
  expect(await getToken(device, true)).toMatchObject({ scheme: "bearer" });
  await device.context().close();
});

test("a second tab follows a sign-in and a sign-out of the first", async ({
  context,
  page,
}) => {
  const other = await context.newPage();

  await open(other);

  const { principal } = await signUp(page);

  await expect.poll(() => getState(other)).toMatchObject({ principal });
  await page.evaluate(() => supabaseLab.end());
  await expect.poll(() => getState(other)).toEqual({ status: "signed-out" });
});

const ENDINGS = {
  "was deleted": (id: string) => admin.auth.admin.deleteUser(id),
  "was banned": (id: string) =>
    admin.auth.admin.updateUserById(id, { ban_duration: "1h" }),
};

for (const [what, end] of Object.entries(ENDINGS)) {
  test(`a forced token of somebody who ${what} asks for a login`, async ({
    page,
  }) => {
    const { principal } = await signUp(page);

    expect((await end(principal.subject)).error).toBeNull();
    expect(await page.evaluate(() => supabaseLab.getToken(true))).toEqual({
      code: "INTERACTION_REQUIRED",
    });
  });
}

test("somebody who comes back after the session ended elsewhere is signed out", async ({
  page,
}) => {
  const { principal } = await signUp(page);

  await page.goto("about:blank");
  await admin.auth.admin.deleteUser(principal.subject);
  await expireSession(page);
  await open(page);

  expect(await page.evaluate(() => supabaseLab.getStatuses())).toEqual([
    "initializing",
    "signed-out",
  ]);
});

test("the server reads the same session from the browser's cookies", async ({
  page,
}) => {
  const { principal, user, guest } = await signUp(page);
  const { state, headers } = await readRequest(page);

  // Supabase Auth writes some dates and flags in another way when it is asked again.
  expect(state).toEqual({
    status: "signed-in",
    session: {
      principal,
      user: expect.objectContaining({ id: user.id, email: user.email }),
      guest,
      impersonated: false,
    },
  });
  expect(headers.getSetCookie()).toEqual([]);
});

test("the server renews an expired session and hands the new cookies back", async ({
  page,
}) => {
  const { principal } = await signUp(page);

  const { state, headers } = await readRequest(page, (cookie) =>
    editSessionCookie(cookie, { expires_at: 1 }),
  );

  expect(state).toMatchObject({ status: "signed-in", session: { principal } });
  expect(headers.getSetCookie().length).toBeGreaterThan(0);
  expect(headers.get("cache-control")).toContain("no-store");
});

test("a session that ended is signed-out on the server", async ({ page }) => {
  const { principal } = await signUp(page);

  expect((await readRequest(page, () => "")).state).toEqual({
    status: "signed-out",
  });

  await admin.auth.admin.deleteUser(principal.subject);
  expect((await readRequest(page)).state).toEqual({ status: "signed-out" });
});

test("a banned user is signed-out on the server", async ({ page }) => {
  const { principal } = await signUp(page);

  await admin.auth.admin.updateUserById(principal.subject, {
    ban_duration: "1h",
  });
  expect((await readRequest(page)).state).toEqual({ status: "signed-out" });
});
