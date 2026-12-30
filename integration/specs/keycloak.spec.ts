import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { ISSUER } from "anchor-integration/shared/endpoints";
import {
  askUserinfo,
  endLogin,
  fillLogin,
  getClaims,
} from "anchor-integration/specs/keycloakServer";

const open = async (page: Page) => {
  await page.goto("/keycloak/");
  await page.evaluate(() => keycloakLab.startedWithInit);
};

const getState = (page: Page) => page.evaluate(() => keycloakLab.getState());

const getToken = async (page: Page, forceRefresh = false) => {
  const token = await page.evaluate(
    (force) => keycloakLab.getToken(force),
    forceRefresh,
  );

  if ("code" in token) {
    throw new Error(`Expected a token, not ${token.code}.`);
  }

  return token;
};

const logIn = async (page: Page, username = "ada") => {
  await open(page);
  await page.evaluate(() => keycloakLab.login());
  await fillLogin(page, username);
  await page.waitForURL("**/keycloak/**");
  await page.evaluate(() => keycloakLab.startedWithInit);
};

test("a login on Keycloak's own page comes back as a session", async ({
  page,
}) => {
  await open(page);
  expect(await getState(page)).toEqual({ status: "signed-out" });

  await logIn(page);

  const token = await getToken(page);

  expect(await getState(page)).toEqual({
    status: "signed-in",
    key: expect.any(String),
    principal: {
      authority: ISSUER,
      subject: getClaims(token.value).sub,
      tenant: null,
    },
    user: {
      sub: getClaims(token.value).sub,
      name: "Ada Lovelace",
      preferred_username: "ada",
      given_name: "Ada",
      family_name: "Lovelace",
      email: "ada@example.com",
      email_verified: true,
    },
    guest: false,
  });
});

test("a reload finds the login in the hidden page and never says signed-out", async ({
  page,
}) => {
  await logIn(page);
  await open(page);

  expect(await page.evaluate(() => keycloakLab.getStatuses())).toEqual([
    "initializing",
    "signed-in",
  ]);
});

test("a token is kept, a forced one is new, and Keycloak accepts both", async ({
  page,
}) => {
  await logIn(page);

  const first = await getToken(page);
  const same = await getToken(page);
  const forced = await getToken(page, true);

  expect(same).toEqual(first);
  expect(forced).toEqual({
    value: expect.any(String),
    kind: "access-token",
    scheme: "Bearer",
  });
  expect(forced.value).not.toBe(first.value);
  expect(await askUserinfo(first.value)).toBe(200);
  expect(await askUserinfo(forced.value)).toBe(200);
});

test("ending clears the session, and the page it hands over ends Keycloak's too", async ({
  page,
}) => {
  await logIn(page);

  const token = await getToken(page);
  const result = await page.evaluate(() => keycloakLab.end());

  expect(result).toEqual({
    local: "completed",
    remote: "unknown",
    navigation: { url: expect.stringContaining(`${ISSUER}/`) },
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });
  expect(await askUserinfo(token.value)).toBe(200);

  await page.goto(result.navigation?.url ?? "");
  await page.waitForURL("**/keycloak/**");
  await page.evaluate(() => keycloakLab.startedWithInit);

  expect(await getState(page)).toEqual({ status: "signed-out" });
  expect(await askUserinfo(token.value)).toBe(401);
});

test("a login that an administrator ended is found by the next forced token", async ({
  page,
}) => {
  await logIn(page);
  await endLogin((await getToken(page)).value);

  expect(await page.evaluate(() => keycloakLab.getToken(true))).toEqual({
    code: "SESSION_CHANGED",
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });
});

test("a logout in another tab signs this one out by itself", async ({
  context,
  page,
}) => {
  await logIn(page);

  const other = await context.newPage();

  await open(other);

  const { navigation } = await other.evaluate(() => keycloakLab.end());

  await other.goto(navigation?.url ?? "");
  await expect.poll(() => getState(page)).toEqual({ status: "signed-out" });
});
