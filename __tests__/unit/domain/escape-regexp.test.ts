import { describe, expect, it } from "vitest";
import { escapeRegExp } from "@/lib/domain/escape-regexp";

describe("escapeRegExp", () => {
  it("makes every regular expression metacharacter match itself", () => {
    const metacharacters = ".*+?^${}()|[]\\";

    const pattern = new RegExp(`^${escapeRegExp(metacharacters)}$`);

    expect(pattern.test(metacharacters)).toBe(true);
    expect(pattern.test("anything else")).toBe(false);
  });

  it("matches a role with metacharacters only as literal text", () => {
    const pattern = new RegExp(escapeRegExp("c++ (node.js)|a"));

    expect(pattern.test("senior c++ (node.js)|a engineer")).toBe(true);
    expect(pattern.test("c (nodexjs)")).toBe(false);
    expect(pattern.test("a")).toBe(false);
  });

  it("leaves text without metacharacters unchanged", () => {
    expect(escapeRegExp("backend engineer")).toBe("backend engineer");
  });
});
