export const isFromCache = (result: object) =>
  "fromCache" in result && result.fromCache === true;
