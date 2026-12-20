export type EmailContent = { subject: string; text: string };

export function passwordResetEmail(link: string): EmailContent {
  return {
    subject: "Reset your BuzzScout password",
    text: [
      "We received a request to reset the password for your BuzzScout account.",
      "",
      "Use this link to choose a new password:",
      link,
      "",
      "If you did not ask for this, you can ignore this email and your password will stay the same.",
    ].join("\n"),
  };
}

export function verificationEmail(link: string): EmailContent {
  return {
    subject: "Verify your BuzzScout email address",
    text: [
      "Use this link to confirm your email address for your BuzzScout account:",
      link,
      "",
      "If you did not create a BuzzScout account, you can ignore this email.",
    ].join("\n"),
  };
}
