import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("root layout", () => {
  it("carries no decorative art, so working pages stay plain", () => {
    const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");

    expect(layout).not.toMatch(/Hills|Honeycomb/);
  });
});
