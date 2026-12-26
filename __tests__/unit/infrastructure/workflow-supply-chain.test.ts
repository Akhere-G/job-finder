import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPOSITORY_ROOT = process.cwd();
const WORKFLOW_DIRECTORY = ".github/workflows";
const DEPENDABOT_CONFIG = ".github/dependabot.yml";
const PINNED_ACTION = /^[\w.-]+\/[\w.-]+(\/[\w./-]+)?@[0-9a-f]{40}(\s+#.*)?$/;
const CREDENTIALED_WORKFLOWS = ["deploy.yml", "ops.yml"];

function readRepositoryFile(path: string): string {
  return readFileSync(join(REPOSITORY_ROOT, path), "utf8");
}

function workflowFiles(): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(join(REPOSITORY_ROOT, WORKFLOW_DIRECTORY))) {
    if (entry.endsWith(".yml") || entry.endsWith(".yaml")) files.push(entry);
  }
  return files;
}

function actionReferences(workflow: string): string[] {
  const references: string[] = [];
  for (const line of workflow.split("\n")) {
    const match = /^\s*(?:-\s+)?uses:\s*(.+)$/.exec(line);
    if (match && !match[1].startsWith("./")) references.push(match[1].trim());
  }
  return references;
}

describe("GitHub Actions supply chain", () => {
  it.each(workflowFiles())(
    "%s pins every third-party action to a full commit SHA",
    (file) => {
      const unpinned: string[] = [];
      for (const reference of actionReferences(
        readRepositoryFile(join(WORKFLOW_DIRECTORY, file)),
      )) {
        if (!PINNED_ACTION.test(reference)) unpinned.push(reference);
      }

      expect(unpinned).toEqual([]);
    },
  );

  it.each(CREDENTIALED_WORKFLOWS)(
    "%s installs dependencies without running their install scripts",
    (file) => {
      const workflow = readRepositoryFile(join(WORKFLOW_DIRECTORY, file));
      const installs = workflow.match(/npm ci\b.*/g) ?? [];

      expect(installs.length).toBeGreaterThan(0);
      for (const install of installs) {
        expect(install).toContain("--ignore-scripts");
      }
    },
  );

  it("keeps Actions, npm and the Docker base image updated by Dependabot", () => {
    const config = readRepositoryFile(DEPENDABOT_CONFIG);

    expect(config).toContain("version: 2");
    for (const ecosystem of ["github-actions", "npm", "docker"]) {
      expect(config).toContain(`package-ecosystem: ${ecosystem}`);
    }
  });
});
