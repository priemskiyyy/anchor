import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { firebase } from "@priemskiyyy/anchor-firebase-node";
import { getRequestSession } from "@priemskiyyy/anchor-server";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  FIREBASE_EMULATOR,
  FIREBASE_PROJECT,
  PAGE,
} from "anchor-integration/shared/endpoints";

process.env.FIREBASE_AUTH_EMULATOR_HOST = FIREBASE_EMULATOR;

const admin = getAuth(initializeApp({ projectId: FIREBASE_PROJECT }));

const createEmail = () => `${randomUUID()}@example.com`;

const getState = (page: Page) => page.evaluate(() => firebaseLab.getState());

const open = async (page: Page) => {
  await page.goto("/firebase/");
  await expect
    .poll(async () => (await getState(page)).status)
    .not.toBe("initializing");
};

const getSignedIn = async (page: Page) => {
  const state = await getState(page);

  if (state.status !== "signed-in") {
    throw new Error(`Expected a session, not ${state.status}.`);
  }

  return state;
};

const signUp = async (page: Page, email = createEmail()) => {
  await open(page);
  await page.evaluate((address) => firebaseLab.signUp(address), email);

  return getSignedIn(page);
};

const getToken = async (page: Page, forceRefresh = false) => {
  const token = await page.evaluate(
    (force) => firebaseLab.getToken(force),
    forceRefresh,
  );

  if ("code" in token) {
    throw new Error(`Expected a token, not ${token.code}.`);
  }

  return token;
};

const readRequest = async (headers: Record<string, string>) => {
  const { state } = await getRequestSession(new Request(PAGE, { headers }), {
    adapter: firebase({ sdk: admin, checkRevoked: true }),
  });

  return state;
};

test("a sign-up is a session, and a reload keeps it", async ({ page }) => {
  const email = createEmail();
  const state = await signUp(page, email);

  expect(state).toEqual({
    status: "signed-in",
    key: expect.any(String),
    principal: {
      authority: `https://securetoken.google.com/${FIREBASE_PROJECT}`,
      subject: expect.any(String),
      tenant: null,
    },
    user: {
      uid: state.principal.subject,
      email,
      emailVerified: false,
      displayName: null,
      photoURL: null,
      phoneNumber: null,
    },
    guest: false,
  });

  await open(page);
  expect(await page.evaluate(() => firebaseLab.getStatuses())).toEqual([
    "initializing",
    "signed-in",
  ]);
});

test("a guest who signs up stays the same principal", async ({ page }) => {
  await open(page);
  await page.evaluate(() => firebaseLab.signInAnonymously());

  const guest = await getSignedIn(page);

  await page.evaluate(
    (address) => firebaseLab.upgradeGuest(address),
    createEmail(),
  );

  expect(guest.guest).toBe(true);
  expect(await getState(page)).toMatchObject({
    principal: guest.principal,
    guest: false,
  });
});

test("a second tab follows a sign-in and a sign-out of the first", async ({
  context,
  page,
}) => {
  const other = await context.newPage();

  await open(other);

  const { principal } = await signUp(page);

  await expect.poll(() => getState(other)).toMatchObject({ principal });
  expect(await page.evaluate(() => firebaseLab.end())).toEqual({
    local: "completed",
    remote: "not-applicable",
    navigation: null,
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });
  await expect.poll(() => getState(other)).toEqual({ status: "signed-out" });
});

test("a forced token of somebody whose refresh token is refused asks for a login", async ({
  page,
}) => {
  const { principal } = await signUp(page);

  await admin.deleteUser(principal.subject);
  expect(await page.evaluate(() => firebaseLab.getToken(true))).toEqual({
    code: "INTERACTION_REQUIRED",
  });
});

test("a forced token of somebody who was disabled finds that Firebase signed them out", async ({
  page,
}) => {
  const { principal } = await signUp(page);

  await admin.updateUser(principal.subject, { disabled: true });
  expect(await page.evaluate(() => firebaseLab.getToken(true))).toEqual({
    code: "SESSION_CHANGED",
  });
  expect(await getState(page)).toEqual({ status: "signed-out" });
});

test("the server reads the same session from the browser's token and from a session cookie", async ({
  page,
}) => {
  const { principal, user, guest } = await signUp(page);
  const { scheme, value } = await getToken(page, true);
  const session = { principal, user, guest, impersonated: false };

  expect(await readRequest({ authorization: `${scheme} ${value}` })).toEqual({
    status: "signed-in",
    session,
  });

  const cookie = await admin.createSessionCookie(value, {
    expiresIn: 3_600_000,
  });

  expect(await readRequest({ cookie: `__session=${cookie}` })).toEqual({
    status: "signed-in",
    session,
  });

  await admin.updateUser(principal.subject, { disabled: true });
  expect(await readRequest({ cookie: `__session=${cookie}` })).toEqual({
    status: "signed-out",
  });
});
