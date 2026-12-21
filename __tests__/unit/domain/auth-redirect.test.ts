import { describe, expect, it } from "vitest";
import { authRedirectPath } from "@/lib/domain/auth-redirect";

describe("authRedirectPath", () => {
  it.each([
    ["/saved", true, "/saved"],
    ["/jobs?roles=QA", false, "/jobs?roles=QA"],
    [null, true, "/onboarding/complete"],
    [null, false, "/searches"],
  ])("with next %s and draft %s goes to %s", (next, hasDraft, expected) => {
    expect(authRedirectPath(next, hasDraft)).toBe(expected);
  });
});
