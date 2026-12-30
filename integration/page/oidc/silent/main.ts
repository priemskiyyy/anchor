import { createUserManager } from "anchor-integration/page/oidc/createUserManager";

await createUserManager().signinSilentCallback();
