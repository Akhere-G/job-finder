import { randomUUID } from "node:crypto";
import { EmailSendError, type createEmailSender } from "../email/send-email";
import { passwordResetEmail, verificationEmail } from "../email/templates";
import { errorName, logAuthEvent } from "./log";

export type EmailSender = ReturnType<typeof createEmailSender>;
export type RunInBackground = (task: Promise<void>) => void;

export type HasPassword = (userId: string) => Promise<boolean>;
type AccountEmail = { user: { id: string; email: string }; url: string };
type Template = typeof passwordResetEmail;

export function createAccountEmails(
  emailSender: EmailSender,
  runInBackground: RunInBackground,
  hasPassword: HasPassword,
) {
  function send(template: Template, { user, url }: AccountEmail) {
    return emailSender.send({ to: user.email, ...template(url) });
  }

  async function sendToPasswordHolder(email: AccountEmail): Promise<void> {
    if (await hasPassword(email.user.id)) {
      await send(passwordResetEmail, email);
    }
  }

  async function reportFailure(delivery: Promise<void>): Promise<void> {
    try {
      await delivery;
    } catch (error) {
      logAuthEvent("error", "AUTH_EMAIL_FAILED", {
        error: errorName(error),
        reason: error instanceof EmailSendError ? error.message : "Unexpected",
        requestId: randomUUID(),
      });
    }
  }

  return {
    async sendResetPassword(email: AccountEmail): Promise<void> {
      runInBackground(reportFailure(sendToPasswordHolder(email)));
    },
    async sendVerificationEmail(email: AccountEmail): Promise<void> {
      runInBackground(reportFailure(send(verificationEmail, email)));
    },
  };
}
