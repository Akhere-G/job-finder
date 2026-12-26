import { describe, expect, it } from "vitest";
import { authRedirectPath } from "@/lib/domain/auth-redirect";

describe("authRedirectPath", () => {
  it.each([
    ["/applications", "/applications"],
    ["/jobs?roles=QA", "/jobs?roles=QA"],
    [null, "/jobs"],
  ])("with next %s goes to %s", (next, expected) => {
    expect(authRedirectPath(next)).toBe(expected);
  });
});
