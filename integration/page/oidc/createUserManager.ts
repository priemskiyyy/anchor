import { UserManager, WebStorageStateStore } from "oidc-client-ts";
import { ISSUER } from "anchor-integration/shared/endpoints";

export const createUserManager = () =>
  new UserManager({
    authority: ISSUER,
    client_id: "web",
    redirect_uri: `${location.origin}/oidc/`,
    silent_redirect_uri: `${location.origin}/oidc/silent/`,
    popup_redirect_uri: `${location.origin}/oidc/popup/`,
    post_logout_redirect_uri: `${location.origin}/oidc/`,
    scope: "openid profile email",
    userStore: new WebStorageStateStore({ store: localStorage }),
    automaticSilentRenew: false,
    monitorSession: true,
    checkSessionIntervalInSeconds: 1,
  });
