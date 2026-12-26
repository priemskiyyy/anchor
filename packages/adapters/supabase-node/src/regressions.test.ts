import { getRequestSession } from "@priemskiyyy/anchor-server";
import { createServerClient } from "@supabase/ssr";
import {
  createFakeSupabaseAuth,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
} from "src/fakeSupabaseAuth.fixture";
import { supabase } from "src/supabase";
import { expect, test, vi } from "vitest";

const createThrowingAdapter = (
  auth: ReturnType<typeof createFakeSupabaseAuth>,
) =>
  supabase({
    sdk: (cookies) =>
      createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        cookies,
        auth: { throwOnError: true },
        global: { fetch: auth.fetch },
      }),
  });

const requestWithCookie = (cookie: string) =>
  new Request("https://app.example.com/", { headers: { cookie } });

test("a session ended elsewhere is signed out, not unavailable, for a server client created with throwOnError", async () => {
  const auth = createFakeSupabaseAuth();
  const ada = await auth.signUp("ada");

  await auth.signOut(ada.cookie);

  const { state, headers } = await getRequestSession(
    requestWithCookie(ada.cookie),
    { adapter: createThrowingAdapter(auth) },
  );

  expect(headers.getSetCookie()).toEqual([
    "sb-anchor-auth-token=; Max-Age=0; Path=/; SameSite=Lax",
  ]);
  expect(
    state,
    "supabase-js throws the same AuthSessionMissingError it otherwise answers, which is Supabase Auth's word that the session is gone",
  ).toEqual({ status: "signed-out" });
});

test("a refused refresh token is signed out, not unavailable, for a server client created with throwOnError", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});

  const auth = createFakeSupabaseAuth({ lifetime: -60 });
  const ada = await auth.signUp("ada");

  await auth.signOut(ada.cookie);

  const { state } = await getRequestSession(requestWithCookie(ada.cookie), {
    adapter: createThrowingAdapter(auth),
  });

  expect(
    state,
    "refresh_token_not_found is one of the codes the page lists as signed out",
  ).toEqual({ status: "signed-out" });
});
