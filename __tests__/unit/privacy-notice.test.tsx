import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage from "@/app/privacy/page";

afterEach(cleanup);

function noticeText(): string {
  render(<PrivacyPage />);
  return screen.getByRole("article").textContent ?? "";
}

describe("privacy notice V3 items (spec 09 §2 data inventory)", () => {
  it.each([
    [
      "email digests go only to verified, opted-in addresses through Resend",
      /Resend sends digests only to a verified email address that has opted in/,
    ],
    [
      "profile and search embeddings, and the career text the provider receives",
      /Amazon Bedrock in the London region/,
    ],
    [
      "embedding inputs have names and contact details removed",
      /remove your name as it appears on your account, email\s+addresses, links and phone numbers/,
    ],
    [
      "embeddings are kept until changed or the account is deleted",
      /until the text changes or you delete your account/,
    ],
    [
      "notifications and deliveries are kept 90 days without email bodies",
      /Digest history .* 90 days/,
    ],
    [
      "notification records hold job IDs and statuses only",
      /not the email itself/,
    ],
    [
      "workflow history and queue messages carry IDs only",
      /only record IDs, never your profile/,
    ],
    [
      "job descriptions and embeddings are cleared 90 days after a job closes",
      /cleared 90 days after the job closes/,
    ],
    [
      "AWS processes scheduled matching and notifications",
      /Amazon Web Services runs the daily matching/,
    ],
    [
      "digests can be turned off in Settings, per search or from each email",
      /unsubscribe link in each email/,
    ],
  ])("describes that %s", (_row, pattern) => {
    expect(noticeText()).toMatch(pattern);
  });
});
