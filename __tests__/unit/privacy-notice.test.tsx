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

describe("privacy notice CV import items (D62)", () => {
  it("has a CV import entry that the upload notice can link to", () => {
    render(<PrivacyPage />);

    const entry = document.getElementById("cv-import");
    expect(entry?.textContent).toMatch(/CV import/);
  });

  it.each([
    [
      "the file and its text are read in memory for that one request",
      /in memory, only for that request/,
    ],
    [
      "Amazon Bedrock in London reads it and keeps nothing",
      /Amazon Bedrock in the London region reads the text/,
    ],
    [
      "nothing from the CV is stored or logged",
      /We do not store or log your CV or its text/,
    ],
    [
      "only criteria the person confirms are saved",
      /Only the criteria you confirm are saved, and only when you search or save/,
    ],
    [
      "contact details are removed before the model sees the text",
      /email addresses, links and phone numbers are removed/,
    ],
    [
      "the lawful basis is the request plus explicit consent",
      /explicit consent, which you give with the tick box/,
    ],
  ])("says that %s", (_row, pattern) => {
    expect(noticeText()).toMatch(pattern);
  });
});

describe("privacy notice profile-first items (T23.17)", () => {
  it.each([
    [
      "the Profile's experience timeline, projects and target roles",
      /experience timeline, projects, target roles/,
    ],
    [
      "home town and maximum distance are used only to rank and show distance",
      /home town and the furthest you will travel[^.]*only to rank jobs and show how far away they are/,
    ],
    ["daily matches and how long they are kept", /Daily matches/],
    [
      "job insights are catalogue data with no personal data",
      /Job insights[\s\S]*no personal data/,
    ],
    [
      "application statuses and check-in times",
      /status you give each job[\s\S]*check-in/,
    ],
    [
      "the ONS place names under the Open Government Licence",
      /Office for National Statistics[\s\S]*Open Government Licence/,
    ],
  ])("describes %s", (_row, pattern) => {
    expect(noticeText()).toMatch(pattern);
  });
});

describe("privacy notice after the profile-first change (T23.14)", () => {
  it("no longer describes saved searches, search alerts, Signals or browser saves", () => {
    const text = noticeText();

    expect(text).not.toMatch(/saved search/i);
    expect(text).not.toMatch(/alerts/i);
    expect(text).not.toMatch(/signals/i);
    expect(text).not.toMatch(/stay in this browser/i);
    expect(document.querySelector('a[href="/saved"]')).toBeNull();
  });

  it("says one daily digest goes to each person with new matches", () => {
    expect(noticeText()).toMatch(/at most one a day, listing only jobs/);
  });
});
