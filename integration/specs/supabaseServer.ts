import { createHmac } from "node:crypto";
import { stringFromBase64URL, stringToBase64URL } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE } from "anchor-integration/shared/endpoints";

/** The secret of compose.yaml, which exists only there. */
const JWT_SECRET = "anchor-integration-secret-that-signs-nothing-else";

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const createServiceRoleKey = () => {
  const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    role: "service_role",
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}`;

  const signature = createHmac("sha256", JWT_SECRET)
    .update(content)
    .digest("base64url");

  return `${content}.${signature}`;
};

/** A client that may do what an administrator does. */
export const createSupabaseAdmin = () =>
  createClient(SUPABASE, createServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const PREFIX = "base64-";

/** Changes the session inside a Cookie header, whose chunks @supabase/ssr numbers from 0. */
export const editSessionCookie = (cookie: string, changes: object) => {
  const chunks = cookie
    .split("; ")
    .map((part) => part.split("="))
    .filter(([name = ""]) => /-auth-token(?:\.\d+)?$/.test(name))
    .sort(([a = ""], [b = ""]) => a.localeCompare(b));

  const name = chunks[0]?.[0]?.replace(/\.0$/, "");
  const text = chunks.map(([, value]) => value).join("");
  const session = JSON.parse(stringFromBase64URL(text.slice(PREFIX.length)));

  return `${name}=${PREFIX}${stringToBase64URL(
    JSON.stringify({ ...session, ...changes }),
  )}`;
};
