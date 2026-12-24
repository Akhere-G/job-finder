import { z } from "zod";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;
const FIRST_SERVER_ERROR_STATUS = 500;

export type EmailSenderSettings = { apiKey: string; from: string };
export type EmailMessage = { to: string; subject: string; text: string };
export type KeyedEmailMessage = EmailMessage & {
  html: string;
  headers: Record<string, string>;
  idempotencyKey: string;
};
export type EmailDelivery = { providerMessageId: string | null };
export type EmailSender = {
  send(message: EmailMessage): Promise<void>;
  deliver(message: KeyedEmailMessage): Promise<EmailDelivery>;
};

const acceptedResponseSchema = z.looseObject({ id: z.string().min(1) });

export class EmailSendError extends Error {
  readonly code: string;

  constructor(message: string, code = "failed") {
    super(message);
    this.name = "EmailSendError";
    this.code = code;
  }
}

class RetryableEmailSendError extends EmailSendError {}

type ResendRequest = {
  body: Record<string, unknown>;
  idempotencyKey?: string;
};

function requestHeaders(
  settings: EmailSenderSettings,
  idempotencyKey: string | undefined,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${settings.apiKey}`,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return headers;
}

async function postEmail(
  settings: EmailSenderSettings,
  request: ResendRequest,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: requestHeaders(settings, request.idempotencyKey),
      body: JSON.stringify({ from: settings.from, ...request.body }),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new RetryableEmailSendError("Email request timed out", "timeout");
    }
    throw new EmailSendError("Email request failed", "network");
  } finally {
    clearTimeout(timeout);
  }
}

async function attemptSend(
  settings: EmailSenderSettings,
  request: ResendRequest,
): Promise<Response> {
  const response = await postEmail(settings, request);
  if (response.ok) return response;
  const failureMessage = `Email provider responded with status ${response.status}`;
  const code = `http_${response.status}`;
  if (response.status >= FIRST_SERVER_ERROR_STATUS) {
    throw new RetryableEmailSendError(failureMessage, code);
  }
  throw new EmailSendError(failureMessage, code);
}

async function sendWithRetry(
  settings: EmailSenderSettings,
  request: ResendRequest,
): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await attemptSend(settings, request);
    } catch (error) {
      const canRetry =
        error instanceof RetryableEmailSendError && attempt < MAX_ATTEMPTS;
      if (!canRetry) throw error;
    }
  }
}

async function providerMessageIdOf(response: Response): Promise<string | null> {
  try {
    const parsed = acceptedResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data.id : null;
  } catch {
    return null;
  }
}

function messageBody(message: EmailMessage): Record<string, unknown> {
  return { to: [message.to], subject: message.subject, text: message.text };
}

export function createEmailSender(settings: EmailSenderSettings): EmailSender {
  return {
    async send(message) {
      await sendWithRetry(settings, { body: messageBody(message) });
    },
    async deliver(message) {
      const response = await sendWithRetry(settings, {
        body: {
          ...messageBody(message),
          html: message.html,
          headers: message.headers,
        },
        idempotencyKey: message.idempotencyKey,
      });
      return { providerMessageId: await providerMessageIdOf(response) };
    },
  };
}
