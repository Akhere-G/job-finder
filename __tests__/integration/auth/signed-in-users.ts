import * as z from "zod";
import { BASE_URL, cookiesFrom, type AuthHarness } from "./auth-harness";

const USER_A_EMAIL = "user-a@example.com";
const USER_B_EMAIL = "user-b@example.com";

const sessionSchema = z.object({ user: z.object({ id: z.uuid() }) });

async function createSignedInUser(harness: AuthHarness, email: string) {
  const cookie = cookiesFrom(await harness.signUp(email));
  const { user } = sessionSchema.parse(await harness.sessionFor(cookie));

  function headers(extraHeaders: Record<string, string> = {}): Headers {
    return new Headers({ origin: BASE_URL, cookie, ...extraHeaders });
  }

  return { id: user.id, email, cookie, headers };
}

export async function createSignedInUsers(harness: AuthHarness) {
  const userA = await createSignedInUser(harness, USER_A_EMAIL);
  const userB = await createSignedInUser(harness, USER_B_EMAIL);
  return { userA, userB };
}

export type SignedInUsers = Awaited<ReturnType<typeof createSignedInUsers>>;
