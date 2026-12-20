const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;
const FIRST_SERVER_ERROR_STATUS = 500;

export type EmailSenderSettings = { apiKey: string; from: string };
export type EmailMessage = { to: string; subject: string; text: string };

export class EmailSendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailSendError";
  }
}

class RetryableEmailSendError extends EmailSendError {}

async function postEmail(
  settings: EmailSenderSettings,
  message: EmailMessage,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: settings.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new RetryableEmailSendError("Email request timed out");
    }
    throw new EmailSendError("Email request failed");
  } finally {
    clearTimeout(timeout);
  }
}

async function attemptSend(
  settings: EmailSenderSettings,
  message: EmailMessage,
): Promise<void> {
  const response = await postEmail(settings, message);
  if (response.ok) return;
  const failureMessage = `Email provider responded with status ${response.status}`;
  if (response.status >= FIRST_SERVER_ERROR_STATUS) {
    throw new RetryableEmailSendError(failureMessage);
  }
  throw new EmailSendError(failureMessage);
}

export function createEmailSender(settings: EmailSenderSettings): {
  send(message: EmailMessage): Promise<void>;
} {
  return {
    async send(message) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await attemptSend(settings, message);
        } catch (error) {
          const canRetry =
            error instanceof RetryableEmailSendError && attempt < MAX_ATTEMPTS;
          if (!canRetry) throw error;
        }
      }
    },
  };
}
