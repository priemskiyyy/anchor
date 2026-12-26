// `autoRenew: false` keeps renewals to whoever asks for a token, and okta-auth-js renews by itself unless it is set.
export const isRenewalAllowed = (sdk: object) => {
  if (
    !("options" in sdk) ||
    typeof sdk.options !== "object" ||
    sdk.options === null ||
    !("tokenManager" in sdk.options)
  ) {
    return true;
  }

  const { tokenManager } = sdk.options;

  return (
    typeof tokenManager !== "object" ||
    tokenManager === null ||
    !("autoRenew" in tokenManager) ||
    tokenManager.autoRenew !== false
  );
};
