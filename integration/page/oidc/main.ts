import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, oidc } from "@priemskiyyy/anchor-oidc";
import { createLab } from "anchor-integration/page/createLab";
import { createUserManager } from "anchor-integration/page/oidc/createUserManager";

const sdk = createUserManager();

const anchor = new Anchor({
  adapter: oidc({ sdk, tokens: { api: accessToken() } }),
});

const lab = {
  ...createLab(anchor),
  // Not awaited: the page is gone before the promise settles.
  loginWithRedirect: () => {
    sdk.signinRedirect().catch(reportError);
  },
  loginWithPopup: async () => {
    await sdk.signinPopup();
  },
  /** Leaves only Keycloak's cookie to renew with, which needs the hidden iframe. */
  forgetRefreshToken: async () => {
    const user = await sdk.getUser();

    if (user === null) {
      throw new Error("Expected a user.");
    }

    delete user.refresh_token;
    await sdk.storeUser(user);
  },
};

declare global {
  // Playwright calls it with page.evaluate.
  var oidcLab: typeof lab;
}

globalThis.oidcLab = lab;

await anchor.start();

if (new URLSearchParams(location.search).has("code")) {
  await sdk.signinCallback();
  history.replaceState(null, "", location.pathname);
}
