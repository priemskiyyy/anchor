# Integration tests

Every adapter's own tests run against a fake that the same repository wrote. So a fake that misreads the provider lets the adapter and its test agree while both are wrong. This suite asks the servers themselves: the real SDKs sign in from Chromium, and the server adapters read what that browser would send.

| Spec                     | Adapters                    | Server                                            |
| ------------------------ | --------------------------- | ------------------------------------------------- |
| `specs/keycloak.spec.ts` | `keycloak`                  | Keycloak 26.8.3                                   |
| `specs/oidc.spec.ts`     | `oidc`                      | the same Keycloak, as any OpenID Connect provider |
| `specs/supabase.spec.ts` | `supabase`, `supabase-node` | Supabase Auth 2.200.0 over PostgreSQL 18          |
| `specs/firebase.spec.ts` | `firebase`, `firebase-node` | the Auth emulator of firebase-tools 16.0.1        |

## Run

```sh
pnpm test:integration
```

It builds the packages, starts the servers of `compose.yaml` in Docker, runs Playwright, and always removes the containers. Arguments go to Playwright, so `pnpm test:integration oidc` runs one spec. Docker and Chromium (`pnpm exec playwright install chromium`) must be there. It is not part of `pnpm check`, which assumes no Docker.

To keep the servers between two runs:

```sh
docker compose -f integration/compose.yaml up -d --wait
pnpm exec playwright test -c integration/playwright.config.ts
docker compose -f integration/compose.yaml down -v
```

Outside CI, Playwright takes a page that is already served on port 4400. Stop it after a change of a package, or it serves the old one.

| Port | Serves                                                                        |
| ---- | ----------------------------------------------------------------------------- |
| 4400 | The page, and Supabase Auth under `/auth/v1`, where Supabase's gateway has it |
| 4480 | Keycloak, with the realm `servers/realm.json`                                 |
| 4481 | Supabase Auth itself                                                          |
| 4482 | The Firebase Auth emulator                                                    |

## What this does not prove

- Firebase's emulator is Firebase's own code, but not its servers. It answers a deleted user's refresh with `INVALID_REFRESH_TOKEN`, and issues tokens without a signature.
- Supabase Auth is the server Supabase runs, without the rest of a project: no gateway, no hosted project, and tokens signed with a shared secret.
- Everything has the address 127.0.0.1, so the hidden iframes of Keycloak are not third parties here. A browser that blocks the cookies of third parties behaves differently when Keycloak has another domain.
- Only Chromium ran.
