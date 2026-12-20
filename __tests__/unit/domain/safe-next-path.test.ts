import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/domain/safe-next-path";

describe("safe next path", () => {
  it.each(["/", "/searches", "/jobs?role=front%20end&page=2#results"])(
    "keeps the same-site path %j",
    (path) => {
      expect(safeNextPath(path)).toBe(path);
    },
  );

  it.each([
    { input: "an absolute URL", value: "https://evil.example/searches" },
    { input: "a javascript URL", value: "javascript:alert(1)" },
    { input: "a protocol-relative URL", value: "//evil.example" },
    { input: "a slash then backslash", value: "/\\evil.example" },
    { input: "two backslashes", value: "\\\\evil.example" },
    { input: "a backslash then slash", value: "\\/evil.example" },
    { input: "a tab hiding a second slash", value: "/\t/evil.example" },
    { input: "a newline hiding a second slash", value: "/\n/evil.example" },
    { input: "dot segments leaving two slashes", value: "/..//evil.example" },
    { input: "a full-width slash", value: "/\uFF0Fevil.example" },
    { input: "a line separator", value: "/searches\u2028" },
    { input: "a non-ASCII letter", value: "/caf\u00E9" },
    { input: "a path without a leading slash", value: "searches" },
    { input: "an empty string", value: "" },
    { input: "a missing value", value: undefined },
    { input: "a repeated query parameter", value: ["/searches", "/saved"] },
  ])("rejects $input", ({ value }) => {
    expect(safeNextPath(value)).toBeNull();
  });
});
