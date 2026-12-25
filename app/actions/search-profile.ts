import { db } from "@/db/client";
import {
  readProfileDetails,
  type StoredProfileDetails,
} from "@/lib/accounts/read-profile-details";
import { getUser } from "@/lib/auth/session";

export async function loadSearchProfileAction(): Promise<StoredProfileDetails | null> {
  const user = await getUser();
  if (!user) return null;
  try {
    return await readProfileDetails(db, user.id);
  } catch (error) {
    console.error(
      JSON.stringify({
        code: "SEARCH_PROFILE_UNAVAILABLE",
        errorClass: error instanceof Error ? error.name : "unknown",
      }),
    );
    return null;
  }
}
