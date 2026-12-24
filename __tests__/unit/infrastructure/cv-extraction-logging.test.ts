import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPOSITORY_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const INVOCATION_LOGGING = "aws_bedrock_model_invocation_logging_configuration";

function terraformFiles(): string[] {
  return execFileSync(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      "infrastructure",
    ],
    { cwd: REPOSITORY_ROOT, encoding: "utf8" },
  )
    .split("\n")
    .filter((file) => file.endsWith(".tf"));
}

describe("Bedrock invocation logging", () => {
  it("is never configured, so prompts holding CV text are not stored", () => {
    const files = terraformFiles();

    expect(files).toContain("infrastructure/terraform/cv-extraction.tf");
    for (const file of files) {
      expect(readFileSync(join(REPOSITORY_ROOT, file), "utf8")).not.toContain(
        INVOCATION_LOGGING,
      );
    }
  });
});
