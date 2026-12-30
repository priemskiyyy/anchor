import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { ISSUER } from "anchor-integration/shared/endpoints";
import {
  askUserinfo,
  endLogin,
  fillLogin,
  getClaims,
} from "anchor-integration/specs/keycloakServer";

const getState = (page: Page) => page.evaluate(() => oidcLab.getState());

const waitForStatus = (page: Page, status: string) =>
  expect
    .poll(async () => {
      try {
        return (await getState(page)).status;
      } catch {
        // The page itself is replaced while Keycloak sends the browser back.
        return "navigating";
      }
    })
    .toBe(status);

const open = async (page: Page) => {
  await page.goto("/oidc/");
  await expect
    .poll(async () => (await getState(page)).status)
    .not.toBe("initializing");
};

const getToken = async (page: Page, forceRefresh = false) => {
  const token = await page.evaluate(
    (force) => oidcLab.getToken(force),
    forceRefresh,
  );

  if ("code" in token) {
    throw new Error(`Expected a token, not ${token.code}.`);
  }

  return token;
};

const logIn = async (page: Page, username = "ada") => {
  await open(page);
  await page.evaluate(() => oidcLab.loginWithRedirect());
  await fillLogin(page, username);
  await waitForStatus(page, "signed-in");
};

test("a login by redirect comes back as a session", async ({ page }) => {
  await open(page);
  expect(await getState(page)).toEqual({ status: "signed-out" });

  await logIn(page);

  const token = await getToken(page);
  const { sub } = getClaims(token.value);

  expect(token).toMatchObject({ kind: "access-token", scheme: "Bearer" });
  expect(await getState(page)).toMatchObject({
    status: "signed-in",
    principal: { authority: ISSUER, subject: sub, tenant: null },
    user: { sub, name: "Ada Lovelace", email: "ada@example.com" },
  });
});

test("a login in a popup leaves the page where it is", async ({ page }) => {
  await open(page);

  const opened = page.waitForEvent("popup");
  const login = page.evaluate(() => oidcLab.loginWithPopup());

  await fillLogin(await opened, "grace");
  await login;

  expect(await getState(page)).toMatchObject({
    status: "signed-in",
    user: { name: "Grace Hopper" },
  });
  expect(await page.evaluate(() => oidcLab.getStatuses())).toEqual([
    "initializing",
    "signed-out",
    "signed-in",
  ]);
});

test("a reload keeps the session, and a forced token is new", async ({
  page,
}) => {
  await logIn(page);

  const first = await getToken(page);

  await open(page);
  expect(await page.evaluate(() => oidcLab.getStatuses())).toEqual([
    "initializing",
    "signed-in",
  ]);
  expect(await getToken(page)).toEqual(first);

  const forced = await getToken(page, true);

  expect(forced.value).not.toBe(first.value);
  expect(await askUserinfo(forced.value)).toBe(200);
});

test("without a refresh token the hidden iframe renews the same session", async ({
  page,
}) => {
  await logIn(page);
  await page.evaluate(() => oidcLab.forgetRefreshToken());

  const before = await getState(page);
  const first = await getToken(page);
  const forced = await getToken(page, true);

  expect(forced.value).not.toBe(first.value);
  expect(await askUserinfo(forced.value)).toBe(200);
  expect(await getState(page)).toEqual(before);
});

test("ending clears the session, and the page it hands over ends Keycloak's too", async ({
  page,
}) => {
  await logIn(page);

  const token = await getToken(page);
  const result = await page.evaluate(() => oidcLab.end());

  expect(result).toEqual({
    local: "completed",
    remote: "unknown",
    navigation: { url: expect.stringContaining(`${ISSUER}/`) },
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });

  await page.goto(result.navigation?.url ?? "");
  await page.waitForURL("**/oidc/**");

  expect(await askUserinfo(token.value)).toBe(401);
});

test("a login that an administrator ended needs a new login", async ({
  page,
}) => {
  await logIn(page);
  await endLogin((await getToken(page)).value);

  expect(await page.evaluate(() => oidcLab.getToken(true))).toEqual({
    code: "INTERACTION_REQUIRED",
  });
});

test("a logout in another tab signs this one out by itself", async ({
  context,
  page,
}) => {
  await logIn(page);

  const other = await context.newPage();

  await open(other);

  const { navigation } = await other.evaluate(() => oidcLab.end());

  await other.goto(navigation?.url ?? "");
  await expect.poll(() => getState(page)).toEqual({ status: "signed-out" });
});
