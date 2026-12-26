import type { MsalAccountLike } from "src/types/MsalAccountLike";
import { isTenantId } from "src/utils/isTenantId";

// Outside of Microsoft Entra ID there is no tenant to compare.
export const isOtherTenant = (result: object, { tenantId }: MsalAccountLike) =>
  isTenantId(tenantId) &&
  "tenantId" in result &&
  typeof result.tenantId === "string" &&
  result.tenantId !== "" &&
  result.tenantId !== tenantId;
