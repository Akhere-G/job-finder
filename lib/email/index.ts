import "server-only";
import { config } from "@/lib/config";
import { createEmailSender } from "./send-email";

export const emailSender = createEmailSender({
  apiKey: config.RESEND_API_KEY,
  from: config.EMAIL_FROM,
});

export { EmailSendError } from "./send-email";
export { passwordResetEmail, verificationEmail } from "./templates";
