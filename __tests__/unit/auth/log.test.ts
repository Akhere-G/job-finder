import { describe, expect, it } from "vitest";
import { summariseLogMessage } from "../../../lib/auth/log";

const EMAIL = "candidate@example.com";

describe("auth log summaries", () => {
  it("accepts an Error from the library without repeating the email address in it", () => {
    const summary = summariseLogMessage(new Error(`No user for ${EMAIL}`));

    expect(summary).not.toContain(EMAIL);
  });
});
