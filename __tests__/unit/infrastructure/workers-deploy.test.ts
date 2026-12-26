import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPOSITORY_ROOT = process.cwd();
const TERRAFORM_DIRECTORY = "infrastructure/terraform";
const TERRAFORM_WORKFLOW = ".github/workflows/terraform.yml";
const NODE_MAJOR_VERSION = "24";

function readRepositoryFile(path: string): string {
  return readFileSync(join(REPOSITORY_ROOT, path), "utf8");
}

function jobBlock(workflow: string, job: string): string {
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => line === `  ${job}:`);
  if (start === -1) return "";
  const block: string[] = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (/^ {2}\S/.test(line) || /^\S/.test(line)) break;
    block.push(line);
  }
  return block.join("\n");
}

function triggerBlock(workflow: string, trigger: string): string {
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => line === `  ${trigger}:`);
  if (start === -1) return "";
  const block: string[] = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (/^ {0,2}\S/.test(line)) break;
    block.push(line);
  }
  return block.join("\n");
}

function terraformSources(): string[] {
  const directory = join(REPOSITORY_ROOT, TERRAFORM_DIRECTORY);
  if (!existsSync(directory)) return [];
  const sources: string[] = [];
  for (const entry of readdirSync(directory)) {
    if (entry.endsWith(".tf")) {
      sources.push(readFileSync(join(directory, entry), "utf8"));
    }
  }
  return sources;
}

function indexOfFirst(text: string, needle: string): number {
  return text.indexOf(needle);
}

describe("worker packaging scripts", () => {
  const packageJson: unknown = JSON.parse(readRepositoryFile("package.json"));

  function section(name: string): Record<string, unknown> {
    if (
      typeof packageJson === "object" &&
      packageJson !== null &&
      name in packageJson
    ) {
      const value: unknown = Reflect.get(packageJson, name);
      if (typeof value === "object" && value !== null) {
        return Object.fromEntries(Object.entries(value));
      }
    }
    return {};
  }

  it("has a build:workers script that runs the worker build", () => {
    const script = section("scripts")["build:workers"];

    expect(typeof script).toBe("string");
    expect(script).toContain("scripts/build-workers");
  });

  it("depends on esbuild directly for bundling and on the SSM client for secrets", () => {
    const devDependencies = section("devDependencies");
    const dependencies = section("dependencies");

    expect(devDependencies).toHaveProperty("esbuild");
    expect(dependencies).toHaveProperty("@aws-sdk/client-ssm");
  });

  it("keeps the build output out of Git and ESLint", () => {
    const ignored = readRepositoryFile(".gitignore")
      .split("\n")
      .map((line) => line.trim());

    expect(ignored.some((line) => line === "/dist" || line === "dist/")).toBe(
      true,
    );
    expect(readRepositoryFile("eslint.config.mjs")).toContain("dist");
  });
});

describe("Terraform workflow deploys the workers", () => {
  const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);

  it("builds, zips and uploads the bundles in a job that holds no cloud credentials", () => {
    const block = jobBlock(workflow, "build-workers");

    expect(block).toContain("actions/setup-node");
    expect(block).toMatch(
      new RegExp(`node-version:\\s*["']?${NODE_MAJOR_VERSION}`),
    );
    expect(block).not.toContain("id-token");
    expect(block).not.toContain("configure-aws-credentials");
    const install = indexOfFirst(block, "npm ci");
    const build = indexOfFirst(block, "npm run build:workers");
    const zip = indexOfFirst(block, ".zip");
    const upload = indexOfFirst(block, "actions/upload-artifact");
    expect(install).toBeGreaterThan(-1);
    expect(install).toBeLessThan(build);
    expect(build).toBeLessThan(zip);
    expect(zip).toBeLessThan(upload);
  });

  it.each(["plan", "apply"])(
    "%s downloads and hashes the built bundles and never runs npm",
    (job) => {
      const block = jobBlock(workflow, job);
      const terraformCommand =
        job === "plan" ? "terraform plan" : "terraform apply";

      expect(block).toMatch(/needs:.*build-workers/);
      expect(block).not.toMatch(/\bnpm\b/);
      expect(block).not.toContain("actions/setup-node");
      expect(block).toMatch(/openssl dgst -sha256 -binary|base64sha256/);
      const download = indexOfFirst(block, "actions/download-artifact");
      const packages = indexOfFirst(block, "worker_packages");
      const terraform = indexOfFirst(block, terraformCommand);
      expect(download).toBeGreaterThan(-1);
      expect(download).toBeLessThan(packages);
      expect(packages).toBeLessThan(terraform);
    },
  );

  it("still applies only on pushes to main", () => {
    const apply = jobBlock(workflow, "apply");

    expect(apply).toContain("github.event_name == 'push'");
    expect(apply).toContain("github.ref == 'refs/heads/main'");
    expect(apply).toContain("role-to-assume: ${{ vars.AWS_APPLY_ROLE_ARN }}");
  });

  it("redeploys the workers on every push to main because the push trigger has no path filter", () => {
    const push = triggerBlock(workflow, "push");

    expect(push).toContain("branches: [main]");
    expect(push).not.toMatch(/\bpaths(-ignore)?\s*:/);
    expect(jobBlock(workflow, "build-workers")).toContain(
      "npm run build:workers",
    );
  });

  it("reads no repository secrets and no AWS keys", () => {
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\./);
    expect(workflow).not.toContain("AWS_ACCESS_KEY_ID");
    expect(workflow).not.toContain("AWS_SECRET_ACCESS_KEY");
  });
});

describe("Terraform source for the workers", () => {
  const sources = terraformSources().join("\n");

  it("declares one function, role, policy and log group per worker from a shared map", () => {
    expect(sources).toMatch(/resource\s+"aws_lambda_function"\s+"worker"/);
    expect(sources).toMatch(/resource\s+"aws_iam_role"\s+"worker"/);
    expect(sources).toMatch(/resource\s+"aws_iam_role_policy"\s+"worker"/);
    expect(sources).toMatch(/resource\s+"aws_cloudwatch_log_group"\s+"worker"/);
    expect(sources).toMatch(
      /resource\s+"aws_lambda_event_source_mapping"\s+"notification"/,
    );
    expect(sources).toMatch(/variable\s+"worker_packages"/);
  });

  it("uses no managed Lambda execution policy, no policy attachments and no wildcard resource", () => {
    expect(sources).not.toContain("AWSLambdaBasicExecutionRole");
    expect(sources).not.toContain("AWSLambdaSQSQueueExecutionRole");
    expect(sources).not.toMatch(/resource\s+"aws_iam_role_policy_attachment"/);
    expect(sources).not.toMatch(/managed_policy_arns/);
    expect(sources).not.toMatch(/Resource\s*=\s*"\*"/);
    expect(sources).not.toMatch(/resources\s*=\s*\[\s*"\*"\s*\]/);
  });
});
