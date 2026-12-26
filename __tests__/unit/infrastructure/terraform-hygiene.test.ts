import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPOSITORY_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const TERRAFORM_DIRECTORY = "infrastructure/terraform";
const BOOTSTRAP_DIRECTORY = "infrastructure/terraform/bootstrap";
const TERRAFORM_WORKFLOW = ".github/workflows/terraform.yml";
const ACCESS_KEY_ID_PATTERN = /\b(AKIA|ASIA)[0-9A-Z]{16}\b/;
const STATE_FILE_SUFFIXES = [
  ".tfstate",
  ".tfstate.backup",
  ".tfvars",
  ".tfvars.json",
];

function readRepositoryFile(path: string): string {
  return readFileSync(join(REPOSITORY_ROOT, path), "utf8");
}

function listRepositoryFiles(directory: string): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "--", directory],
    { cwd: REPOSITORY_ROOT, encoding: "utf8" },
  );
  return output.split("\n").filter((line) => line !== "");
}

function terraformFiles(directory: string): string[] {
  return listRepositoryFiles(directory).filter((file) => file.endsWith(".tf"));
}

function infrastructureAndWorkflowFiles(): string[] {
  return [
    ...listRepositoryFiles("infrastructure"),
    ...listRepositoryFiles(".github/workflows"),
  ].filter((file) => !file.endsWith(".tftest.hcl"));
}

function findStateAndVariableFiles(files: string[]): string[] {
  return files.filter(
    (file) =>
      file.startsWith("infrastructure/") &&
      STATE_FILE_SUFFIXES.some((suffix) => file.endsWith(suffix)),
  );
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

function topLevelBlock(workflow: string, key: string): string {
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => line === `${key}:`);
  if (start === -1) return "";
  const block: string[] = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    block.push(line);
  }
  return block.join("\n");
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function scalarValuesOfKey(source: string, key: string): string[] {
  const lines = source.split("\n");
  const values: string[] = [];
  const keyPattern = new RegExp(`^(\\s*)(?:- )?${key}:\\s*(.*)$`);
  for (let index = 0; index < lines.length; index += 1) {
    const match = keyPattern.exec(lines[index]);
    if (!match) continue;
    const keyIndent = match[1].length;
    const parts: string[] = [];
    if (!/^[|>][+-]?$/.test(match[2])) parts.push(match[2]);
    for (const next of lines.slice(index + 1)) {
      if (next.trim() !== "" && indentOf(next) <= keyIndent) break;
      parts.push(next.trim());
    }
    values.push(parts.join("\n"));
  }
  return values;
}

function variableBlock(source: string, name: string): string {
  const start = source.indexOf(`variable "${name}"`);
  if (start === -1) return "";
  const end = source.indexOf("\n}", start);
  return source.slice(start, end === -1 ? undefined : end);
}

describe("Terraform configuration holds no long-lived AWS credentials", () => {
  it("contains no access key ids or secret access keys in infrastructure or workflow files", () => {
    const offenders: string[] = [];
    for (const file of infrastructureAndWorkflowFiles()) {
      const content = readRepositoryFile(file);
      const leaksKey =
        ACCESS_KEY_ID_PATTERN.test(content) ||
        /aws_secret_access_key/i.test(content) ||
        /AWS_SECRET_ACCESS_KEY/.test(content) ||
        /AWS_ACCESS_KEY_ID/.test(content);
      if (leaksKey) offenders.push(file);
    }

    expect(terraformFiles(TERRAFORM_DIRECTORY).length).toBeGreaterThan(0);
    expect(listRepositoryFiles(".github/workflows")).toContain(
      TERRAFORM_WORKFLOW,
    );
    expect(offenders).toEqual([]);
  });

  it("declares no IAM users or access keys", () => {
    const offenders: string[] = [];
    for (const file of terraformFiles(TERRAFORM_DIRECTORY)) {
      const content = readRepositoryFile(file);
      if (
        /resource\s+"aws_iam_(user|access_key|user_login_profile|service_specific_credential)"/.test(
          content,
        )
      ) {
        offenders.push(file);
      }
    }

    expect(terraformFiles(TERRAFORM_DIRECTORY).length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });

  it("commits no state files, variable files or provider caches", () => {
    const committed = findStateAndVariableFiles(
      listRepositoryFiles("infrastructure"),
    );

    expect(terraformFiles(TERRAFORM_DIRECTORY).length).toBeGreaterThan(0);
    expect(committed).toEqual([]);
  });

  it("flags a tracked state file and ignores clean file lists", () => {
    const clean = [
      "infrastructure/terraform/backend.tf",
      "infrastructure/terraform/.terraform.lock.hcl",
      "app/page.tsx",
    ];

    expect(findStateAndVariableFiles(clean)).toEqual([]);
    expect(
      findStateAndVariableFiles([
        ...clean,
        "infrastructure/terraform/bootstrap/terraform.tfstate",
        "infrastructure/terraform/prod.tfvars",
      ]),
    ).toEqual([
      "infrastructure/terraform/bootstrap/terraform.tfstate",
      "infrastructure/terraform/prod.tfvars",
    ]);
  });

  it("ignores state, provider caches and variable files but keeps the provider lock file", () => {
    const patterns = readRepositoryFile(".gitignore")
      .split("\n")
      .map((line) => line.trim());

    expect(patterns).toContain("*.tfstate");
    expect(patterns).toContain(".terraform/");
    expect(patterns).toContain("*.tfvars");
    expect(patterns).not.toContain(".terraform.lock.hcl");
    expect(patterns).not.toContain("*.hcl");
  });
});

describe("Terraform configuration conventions", () => {
  it("pins Terraform, the AWS provider and an encrypted S3 backend with native locking", () => {
    const versions = readRepositoryFile(`${TERRAFORM_DIRECTORY}/versions.tf`);
    const backend = readRepositoryFile(`${TERRAFORM_DIRECTORY}/backend.tf`);

    expect(versions).toMatch(/required_version\s*=\s*">=\s*1\.10/);
    expect(versions).toMatch(/source\s*=\s*"hashicorp\/aws"/);
    expect(versions).toMatch(/version\s*=\s*"~>\s*\d+\.\d+"/);
    expect(backend).toMatch(/backend\s+"s3"/);
    expect(backend).toMatch(/use_lockfile\s*=\s*true/);
    expect(backend).toMatch(/encrypt\s*=\s*true/);
    expect(backend).not.toMatch(/dynamodb_table/);
    expect(backend).not.toMatch(/\bbucket\s*=/);
  });

  it("applies the common tags to every resource through provider default tags", () => {
    const providers = readRepositoryFile(`${TERRAFORM_DIRECTORY}/providers.tf`);
    const locals = readRepositoryFile(`${TERRAFORM_DIRECTORY}/locals.tf`);

    expect(providers).toMatch(
      /default_tags\s*{[^}]*tags\s*=\s*local\.common_tags/,
    );
    expect(locals).toMatch(
      /name_prefix\s*=\s*"buzzscout-\$\{var\.environment\}"/,
    );
    expect(locals).toMatch(/Project\s*=\s*"buzzscout"/);
    expect(locals).toMatch(/ManagedBy\s*=\s*"terraform"/);
  });

  it("never gives the budget alert addresses a committed default", () => {
    const variables = readRepositoryFile(`${TERRAFORM_DIRECTORY}/variables.tf`);
    const alertEmails = variableBlock(variables, "budget_alert_emails");

    expect(alertEmails).toMatch(/type\s*=\s*list\(string\)/);
    expect(alertEmails).not.toMatch(/\bdefault\b/);
  });

  it("marks the budget alert addresses sensitive so plans never print them", () => {
    const variables = readRepositoryFile(`${TERRAFORM_DIRECTORY}/variables.tf`);
    const alertEmails = variableBlock(variables, "budget_alert_emails");

    expect(alertEmails).toMatch(/\bsensitive\s*=\s*true\b/);
  });

  it("protects the bootstrap state bucket from destruction and exposes its outputs", () => {
    const bootstrap = terraformFiles(BOOTSTRAP_DIRECTORY)
      .map(readRepositoryFile)
      .join("\n");

    expect(bootstrap).toMatch(/prevent_destroy\s*=\s*true/);
    expect(bootstrap).toMatch(/output\s+"state_bucket_name"/);
    expect(bootstrap).toMatch(/output\s+"plan_role_arn"/);
    expect(bootstrap).toMatch(/output\s+"apply_role_arn"/);
    expect(bootstrap).not.toMatch(/dynamodb/i);
  });
});

describe("Terraform workflow", () => {
  it("checks formatting, validates and runs the native tests without cloud credentials", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const validate = jobBlock(workflow, "validate");

    expect(validate).toContain("terraform fmt -check -recursive");
    expect(validate).toContain("terraform init -backend=false");
    expect(validate).toContain("terraform validate");
    expect(validate).toContain("terraform test");
    expect(validate).toContain(BOOTSTRAP_DIRECTORY);
    expect(validate).not.toContain("role-to-assume");
  });

  it("triggers on every pull request and push to main with no path filter", () => {
    const trigger = topLevelBlock(readRepositoryFile(TERRAFORM_WORKFLOW), "on");

    expect(trigger).toMatch(/^\s{2}pull_request:\s*\n\s+branches:\s*\[main\]/m);
    expect(trigger).toMatch(/^\s{2}push:\s*\n\s+branches:\s*\[main\]/m);
    expect(trigger).not.toMatch(/\bpaths(-ignore)?\s*:/);
  });

  it("plans on pull requests from this repository through OIDC with a role variable", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const plan = jobBlock(workflow, "plan");
    const [condition] = scalarValuesOfKey(plan, "if");

    expect(condition).toContain("github.event_name == 'pull_request'");
    expect(plan).toContain(
      "github.event.pull_request.head.repo.full_name == github.repository",
    );
    expect(plan).toContain("role-to-assume: ${{ vars.AWS_PLAN_ROLE_ARN }}");
    expect(plan).toContain("id-token: write");
    expect(plan).toContain("terraform plan");
    expect(plan).toContain("-input=false");
    expect(plan).toContain("-lock-timeout=");
  });

  it("skips planning while the role, state bucket or alert addresses are not configured", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const [condition] = scalarValuesOfKey(jobBlock(workflow, "plan"), "if");

    expect(condition).toContain("vars.AWS_PLAN_ROLE_ARN != ''");
    expect(condition).toContain("vars.TF_STATE_BUCKET != ''");
    expect(condition).toContain("vars.BUDGET_ALERT_EMAILS != ''");
  });

  it("applies only on pushes to main through OIDC", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const apply = jobBlock(workflow, "apply");

    expect(apply).toContain("github.event_name == 'push'");
    expect(apply).toContain("github.ref == 'refs/heads/main'");
    expect(apply).not.toContain("environment:");
    expect(apply).toMatch(/needs:\s*(\[[^\]]*\bvalidate\b[^\]]*\]|validate)/);
    expect(apply).toContain("role-to-assume: ${{ vars.AWS_APPLY_ROLE_ARN }}");
    expect(apply).toContain("id-token: write");
    expect(apply).toContain("terraform apply");
    expect(apply).not.toContain("AWS_PLAN_ROLE_ARN");
  });

  it("skips applying while the role, state bucket or alert addresses are not configured", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const [condition] = scalarValuesOfKey(jobBlock(workflow, "apply"), "if");

    expect(condition).toContain("vars.AWS_APPLY_ROLE_ARN != ''");
    expect(condition).toContain("vars.TF_STATE_BUCKET != ''");
    expect(condition).toContain("vars.BUDGET_ALERT_EMAILS != ''");
  });

  it("applies exactly the plan it saved and never a bare auto-approved apply", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const apply = jobBlock(workflow, "apply");
    const scripts = scalarValuesOfKey(apply, "run").join("\n");
    const planFile = /terraform plan\b[^\n]*-out=(\S+)/.exec(scripts)?.[1];
    const applyLines = scripts
      .split("\n")
      .filter((line) => line.includes("terraform apply"));

    expect(planFile).toBeDefined();
    expect(applyLines.length).toBeGreaterThan(0);
    for (const line of applyLines) {
      expect(line.trim().endsWith(planFile ?? "")).toBe(true);
      expect(line).toContain("-input=false");
    }
    expect(scripts).not.toMatch(/terraform apply\s+-auto-approve\s*$/m);
  });

  it("passes repository variables to scripts through env and never interpolates them into run", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);
    const scripts = scalarValuesOfKey(workflow, "run");

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      expect(script).not.toContain("${{ vars.");
    }
    for (const job of ["plan", "apply"]) {
      const block = jobBlock(workflow, job);
      const jobScripts = scalarValuesOfKey(block, "run").join("\n");
      expect(block).toMatch(
        /TF_STATE_BUCKET:\s*\$\{\{\s*vars\.TF_STATE_BUCKET\s*\}\}/,
      );
      expect(jobScripts).toMatch(/\$\{?TF_STATE_BUCKET\}?/);
    }
  });

  it("finds interpolated variables in run scripts", () => {
    const workflow = [
      "jobs:",
      "  plan:",
      "    steps:",
      '      - run: terraform init -backend-config="bucket=${{ vars.X }}"',
      "      - name: Multi",
      "        run: |",
      "          echo one",
      "          echo ${{ vars.Y }}",
      "      - name: Safe",
      '        run: terraform init -backend-config="bucket=$X"',
      "        env:",
      "          X: ${{ vars.X }}",
    ].join("\n");
    const offenders = scalarValuesOfKey(workflow, "run").filter((script) =>
      script.includes("${{ vars."),
    );

    expect(offenders).toHaveLength(2);
  });

  it("never reads AWS keys or AWS secrets", () => {
    const workflow = readRepositoryFile(TERRAFORM_WORKFLOW);

    expect(workflow).not.toContain("AWS_ACCESS_KEY_ID");
    expect(workflow).not.toContain("AWS_SECRET_ACCESS_KEY");
    expect(workflow).not.toMatch(/secrets\.AWS/);
    expect(workflow).not.toMatch(/aws-access-key-id|aws-secret-access-key/i);
  });
});
