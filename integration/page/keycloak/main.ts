import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, keycloak } from "@priemskiyyy/anchor-keycloak";
import Keycloak from "keycloak-js";
import { createLab } from "anchor-integration/page/createLab";
import { KEYCLOAK, REALM } from "anchor-integration/shared/endpoints";

const sdk = new Keycloak({ url: KEYCLOAK, realm: REALM, clientId: "web" });

const anchor = new Anchor({
  adapter: keycloak({ sdk, tokens: { api: accessToken() } }),
});

const lab = {
  ...createLab(anchor),
  // Not awaited: the page is gone before the promise settles.
  login: () => {
    sdk.login().catch(reportError);
  },
  startedWithInit: Promise.all([
    anchor.start(),
    sdk.init({
      onLoad: "check-sso",
      silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html`,
      checkLoginIframeInterval: 1,
    }),
  ]),
};

declare global {
  // Playwright calls it with page.evaluate.
  var keycloakLab: typeof lab;
}

globalThis.keycloakLab = lab;
