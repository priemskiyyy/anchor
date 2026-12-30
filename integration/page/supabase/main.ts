import { Anchor } from "@priemskiyyy/anchor";
import { accessToken, supabase } from "@priemskiyyy/anchor-supabase";
import { createBrowserClient } from "@supabase/ssr";
import { createLab } from "anchor-integration/page/createLab";
import { PASSWORD, SUPABASE } from "anchor-integration/shared/endpoints";

// The same cookies the server client of @supabase/ssr reads.
const sdk = createBrowserClient(SUPABASE, "anon");

const anchor = new Anchor({
  adapter: supabase({ sdk, tokens: { api: accessToken() } }),
});

const check = ({ error }: { error: Error | null }) => {
  if (error === null) {
    return;
  }

  throw error;
};

const lab = {
  ...createLab(anchor),
  signUp: async (email: string) =>
    check(await sdk.auth.signUp({ email, password: PASSWORD })),
  signIn: async (email: string) =>
    check(await sdk.auth.signInWithPassword({ email, password: PASSWORD })),
  signInAnonymously: async () => check(await sdk.auth.signInAnonymously()),
  rename: async (name: string) =>
    check(await sdk.auth.updateUser({ data: { name } })),
};

declare global {
  // Playwright calls it with page.evaluate.
  var supabaseLab: typeof lab;
}

globalThis.supabaseLab = lab;

await anchor.start();
