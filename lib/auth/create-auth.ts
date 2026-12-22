import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { betterAuth } from "better-auth";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  accounts,
  sessions,
  users,
  verifications,
  type relations,
} from "../../db/schema";
import {
  createAccountEmails,
  type EmailSender,
  type RunInBackground,
} from "./account-emails";
import { handleFailures } from "./handle-failures";
import { logProductEvent } from "../metrics/product-events";
import { logAuthEvent, summariseLogMessage } from "./log";

const RESET_TOKEN_LIFETIME_SECONDS = 60 * 60;
const FRESH_SESSION_SECONDS = 10 * 60;

type AuthDependencies = {
  db: NodePgDatabase<typeof relations>;
  emailSender: EmailSender;
  settings: {
    secret: string;
    baseURL: string;
    googleClientId: string;
    googleClientSecret: string;
  };
  runInBackground: RunInBackground;
};

export function createAuth({
  db,
  emailSender,
  settings,
  runInBackground,
}: AuthDependencies) {
  async function hasPassword(userId: string): Promise<boolean> {
    const { internalAdapter } = await auth.$context;
    const account = await internalAdapter.findCredentialAccount(userId);
    return Boolean(account?.password);
  }

  const emails = createAccountEmails(emailSender, runInBackground, hasPassword);
  const auth = betterAuth({
    secret: settings.secret,
    baseURL: settings.baseURL,
    trustedOrigins: [settings.baseURL],
    database: drizzleAdapter(db, {
      provider: "pg",
      usePlural: true,
      schema: { users, sessions, accounts, verifications },
      transaction: true,
    }),
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { disableIpTracking: true },
      useSecureCookies: true,
      disableOriginCheck: false,
    },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      sendResetPassword: emails.sendResetPassword,
      resetPasswordTokenExpiresIn: RESET_TOKEN_LIFETIME_SECONDS,
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: emails.sendVerificationEmail,
    },
    verification: { storeIdentifier: "hashed" },
    socialProviders: {
      google: {
        clientId: settings.googleClientId,
        clientSecret: settings.googleClientSecret,
        disableImplicitSignUp: true,
      },
    },
    account: { accountLinking: { requireLocalEmailVerified: true } },
    disabledPaths: ["/link-social"],
    session: { freshAge: FRESH_SESSION_SECONDS },
    user: {
      deleteUser: {
        enabled: true,
        afterDelete: async (user) => {
          logAuthEvent("info", "ACCOUNT_DELETED", { userId: user.id });
        },
      },
      additionalFields: {
        firstName: { type: "string", required: false },
        lastName: { type: "string", required: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            logProductEvent("sign_up", user.id);
          },
        },
      },
      session: {
        create: {
          before: async (session) => ({
            data: { ...session, ipAddress: null, userAgent: null },
          }),
        },
      },
    },
    logger: {
      level: "warn",
      log: (level, message) =>
        logAuthEvent(level === "error" ? "error" : "warn", "AUTH_LIBRARY", {
          message: summariseLogMessage(message),
        }),
    },
    onAPIError: { throw: true },
  });
  const handler = handleFailures(auth.handler);

  return { ...auth, handler, fetch: handler };
}
