import { fromGatekeeper } from "src/fromGatekeeper";
import type { Gatekeeper } from "src/gatekeeper";
import { Anchor } from "@priemskiyyy/anchor";

export const createSession = ({ client }: { client: Gatekeeper }) =>
  new Anchor({ adapter: fromGatekeeper({ client }) });
