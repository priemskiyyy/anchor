import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  ISSUER,
  KEYCLOAK,
  PASSWORD,
  REALM,
} from "anchor-integration/shared/endpoints";

/** Fills in Keycloak's own login page. */
export const fillLogin = async (page: Page, username: string) => {
  await page.getByLabel("Username or email").fill(username);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign In" }).click();
};

export const getClaims = (token: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());

/** What Keycloak itself says about an access token. */
export const askUserinfo = async (token: string) => {
  const response = await fetch(`${ISSUER}/protocol/openid-connect/userinfo`, {
    headers: { authorization: `Bearer ${token}` },
  });

  return response.status;
};

/** Ends one login as an administrator does, without telling the browser. */
export const endLogin = async (token: string) => {
  const login = await fetch(
    `${KEYCLOAK}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: "admin",
        password: "admin",
      }),
    },
  );

  const { access_token } = await login.json();

  const answer = await fetch(
    `${KEYCLOAK}/admin/realms/${REALM}/sessions/${getClaims(token).sid}`,
    {
      method: "DELETE",
      headers: { authorization: `Bearer ${access_token}` },
    },
  );

  expect(answer.status).toBe(204);
};
