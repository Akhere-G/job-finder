// @vitest-environment node
import { describe, expect, it } from "vitest";
import { passwordResetEmail, verificationEmail } from "@/lib/email/templates";

const FIRST_LINK =
  "https://buzzscout.example/reset-password?token=tok-first-7f3a91";
const SECOND_LINK =
  "https://buzzscout.example/verify-email?token=tok-second-c82e04";
const LINK_PLACEHOLDER = "{{link}}";

const TEMPLATES = [
  ["password reset", passwordResetEmail],
  ["email verification", verificationEmail],
] as const;

function occurrencesOf(text: string, fragment: string): number {
  return text.split(fragment).length - 1;
}

function withPlaceholder(
  email: { subject: string; text: string },
  link: string,
) {
  return {
    subject: email.subject,
    text: email.text.split(link).join(LINK_PLACEHOLDER),
  };
}

describe.each(TEMPLATES)("%s email", (_name, buildEmail) => {
  it("contains the link exactly once and only fixed copy otherwise", () => {
    const first = buildEmail(FIRST_LINK);
    const second = buildEmail(SECOND_LINK);

    expect(occurrencesOf(first.text, FIRST_LINK)).toBe(1);
    expect(occurrencesOf(second.text, SECOND_LINK)).toBe(1);
    expect(withPlaceholder(first, FIRST_LINK)).toEqual(
      withPlaceholder(second, SECOND_LINK),
    );
  });

  it("keeps the link out of the subject and uses plain text", () => {
    const email = buildEmail(FIRST_LINK);

    expect(email.subject.length).toBeGreaterThan(0);
    expect(email.subject).not.toContain(FIRST_LINK);
    expect(email.text).not.toMatch(/<\/?[a-z][^>]*>/i);
  });
});

describe("email templates", () => {
  it("give the password reset and the verification email different copy", () => {
    const reset = passwordResetEmail(FIRST_LINK);
    const verification = verificationEmail(FIRST_LINK);

    expect(reset.subject).not.toBe(verification.subject);
    expect(reset.text).not.toBe(verification.text);
  });
});
