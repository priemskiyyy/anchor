import type { SupabaseServerClientLike } from "src/types/SupabaseServerClientLike";
import { isSignedOutError } from "src/utils/isSignedOutError";

const getUserResult = async (client: SupabaseServerClientLike) => {
  try {
    return await client.auth.getUser();
  } catch (error) {
    // A client created with `throwOnError` throws what others answer.
    if (!(error instanceof Error) || !isSignedOutError(error)) {
      throw error;
    }

    return { data: { user: null }, error };
  }
};

export const getServerUser = async (client: SupabaseServerClientLike) => {
  const { data, error } = await getUserResult(client);

  if (error !== null && !isSignedOutError(error)) {
    throw error;
  }

  return data.user;
};
