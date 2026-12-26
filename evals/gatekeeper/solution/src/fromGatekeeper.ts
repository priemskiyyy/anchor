import type { Cashier, Gatekeeper } from "src/gatekeeper";
import { AnchorError } from "@priemskiyyy/anchor";
import type {
  SessionAdapter,
  SessionAnswer,
  SessionIdentity,
} from "@priemskiyyy/anchor";

const AUTHORITY = "https://gatekeeper.example.com";

const getAnswer = (cashier: Cashier | null): SessionAnswer<Cashier> => {
  if (cashier === null) {
    return { status: "signed-out" };
  }

  return {
    status: "signed-in",
    principal: { authority: AUTHORITY, subject: cashier.id, tenant: null },
    user: { ...cashier },
    context: cashier.shop,
    guest: false,
    impersonated: false,
  };
};

const isTheirs = (
  cashier: Cashier | null,
  { principal, context }: SessionIdentity,
) => cashier?.id === principal.subject && cashier.shop === context;

export const fromGatekeeper = ({
  client,
}: {
  client: Gatekeeper;
}): SessionAdapter<Cashier, Gatekeeper, "api"> => ({
  name: "gatekeeper",
  native: client,
  tokens: { api: {} },
  open: (observer) => {
    const handleChange = () => observer.session(getAnswer(client.cashier));

    client.onChange(handleChange);

    return {
      read: async () => {
        await client.refresh();

        // Gatekeeper keeps its failures to itself.
        if (client.lastError !== null) {
          throw client.lastError;
        }

        return getAnswer(client.cashier);
      },
      getToken: async ({ session }) => {
        const value = isTheirs(client.cashier, session)
          ? await client.getToken()
          : null;

        if (value === null || !isTheirs(client.cashier, session)) {
          throw new AnchorError({
            code: "SESSION_CHANGED",
            message: "Another cashier has the till.",
          });
        }

        return { value, kind: "access-token", scheme: "Bearer" };
      },
      end: async ({ session }) => {
        if (!isTheirs(client.cashier, session)) {
          return {
            local: "not-applicable",
            remote: "not-applicable",
            navigation: null,
          };
        }

        await client.signOut();

        if (isTheirs(client.cashier, session)) {
          throw new Error("Gatekeeper kept the cashier signed in.");
        }

        return { local: "completed", remote: "completed", navigation: null };
      },
      dispose: () => client.offChange(handleChange),
    };
  },
});
