import { vi } from "vitest";
import * as z from "zod";
import { createEmailSender } from "../../../lib/email/send-email";
import { emptyAuthTables, testDb } from "../db";

export const BASE_URL = "https://buzzscout.example";
export const AUTH_URL = `${BASE_URL}/api/auth`;
export const NOW = Date.parse("2026-12-13T00:00:00.000Z");
export const EMAIL = "candidate@example.com";
export const PASSWORD = "correct-horse-battery";
export const EMAIL_FROM = "BuzzScout <hello@buzzscout.example>";
export const RESET_PAGE_URL = `${BASE_URL}/reset-password`;

const CLIENT_IP = "198.51.100.12";
const USER_AGENT = "BuzzScoutTestBrowser/1.0";
const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CLIENT_ID = "example-google-client-id";
const TOKEN_LIFETIME_SECONDS = 3600;

const sentEmailSchema = z.object({
  from: z.string(),
  to: z.array(z.string()),
  subject: z.string(),
  text: z.string(),
});

export type SentEmail = z.infer<typeof sentEmailSchema>;
export type GoogleProfile = { email: string; email_verified: boolean };
type RequestOptions = { cookie?: string; origin?: string };

export function cookiesFrom(response: Response): string {
  const pairs: string[] = [];
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";")[0];
    if (!pair.endsWith("=")) pairs.push(pair);
  }
  return pairs.join("; ");
}

export function emailedLink(email: SentEmail): string {
  const link = email.text.match(/https:\/\/\S+/);
  if (!link) throw new Error("Expected a link in the email");
  return link[0];
}

function encodeSegment(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function googleIdToken(profile: GoogleProfile): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "https://accounts.google.com",
    aud: GOOGLE_CLIENT_ID,
    sub: "google-subject-1",
    name: "Test Candidate",
    given_name: "Test",
    family_name: "Candidate",
    iat: issuedAt,
    exp: issuedAt + TOKEN_LIFETIME_SECONDS,
    ...profile,
  };
  return [
    encodeSegment({ alg: "RS256", kid: "test-key" }),
    encodeSegment(claims),
    "signature",
  ].join(".");
}

export async function createAuthHarness() {
  const { createAuth } = await import("../../../lib/auth/create-auth");
  await emptyAuthTables();

  const sentEmails: SentEmail[] = [];
  const tasks: Promise<void>[] = [];
  const emailProvider = vi.fn(async () => Response.json({ id: "email-id" }));
  let googleProfile: GoogleProfile | undefined;

  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === RESEND_EMAILS_URL) {
        sentEmails.push(
          sentEmailSchema.parse(JSON.parse(String(init?.body ?? ""))),
        );
        return emailProvider();
      }
      if (url === GOOGLE_TOKEN_URL && googleProfile) {
        return Response.json({
          access_token: "google-access-token",
          token_type: "Bearer",
          expires_in: TOKEN_LIFETIME_SECONDS,
          scope: "openid email profile",
          id_token: googleIdToken(googleProfile),
        });
      }
      throw new Error("Unexpected outbound request");
    }),
  );

  const auth = createAuth({
    db: testDb,
    emailSender: createEmailSender({
      apiKey: "example-resend-api-key",
      from: EMAIL_FROM,
    }),
    settings: {
      secret: "example-auth-secret-0123456789abcdef",
      baseURL: BASE_URL,
      googleClientId: GOOGLE_CLIENT_ID,
      googleClientSecret: "example-google-client-secret",
    },
    runInBackground: (task) => {
      task.catch(() => {});
      tasks.push(task);
    },
  });

  async function flush() {
    await Promise.allSettled(tasks);
  }

  async function request(
    method: "GET" | "POST",
    url: string,
    { cookie, origin = BASE_URL }: RequestOptions = {},
    body?: object,
  ): Promise<Response> {
    const headers = new Headers({
      origin,
      "user-agent": USER_AGENT,
      "x-forwarded-for": CLIENT_IP,
    });
    if (cookie) headers.set("cookie", cookie);
    if (body) headers.set("content-type", "application/json");
    return auth.handler(
      new Request(url, {
        method,
        headers,
        body: body && JSON.stringify(body),
      }),
    );
  }

  function post(path: string, body: object, options?: RequestOptions) {
    return request("POST", `${AUTH_URL}${path}`, options, body);
  }

  function follow(url: string, options?: RequestOptions) {
    return request("GET", url, options);
  }

  async function signUp(email = EMAIL) {
    const response = await post("/sign-up/email", {
      name: "Test Candidate",
      email,
      password: PASSWORD,
    });
    await flush();
    return response;
  }

  function signIn(password = PASSWORD) {
    return post("/sign-in/email", { email: EMAIL, password });
  }

  async function sessionFor(cookie: string): Promise<unknown> {
    const response = await follow(`${AUTH_URL}/get-session`, { cookie });
    return response.json();
  }

  function startGoogle(requestSignUp: boolean) {
    return post("/sign-in/social", {
      provider: "google",
      callbackURL: "/searches",
      errorCallbackURL: "/sign-in",
      ...(requestSignUp && { requestSignUp }),
    });
  }

  async function signInWithGoogle(
    profile: GoogleProfile,
    { requestSignUp = false } = {},
  ) {
    googleProfile = profile;
    const start = await startGoogle(requestSignUp);
    const { url } = z.object({ url: z.url() }).parse(await start.json());
    const state = new URL(url).searchParams.get("state") ?? "";
    const callback = new URL(`${AUTH_URL}/callback/google`);
    callback.search = new URLSearchParams({
      code: "google-code",
      state,
    }).toString();
    const response = await follow(callback.href, {
      cookie: cookiesFrom(start),
    });
    await flush();
    const location = new URL(response.headers.get("location") ?? "", BASE_URL);
    return { response, location };
  }

  return {
    auth,
    emailProvider,
    sentEmails,
    flush,
    post,
    follow,
    signUp,
    signIn,
    sessionFor,
    startGoogle,
    signInWithGoogle,
  };
}

export type AuthHarness = Awaited<ReturnType<typeof createAuthHarness>>;
