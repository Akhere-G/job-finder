import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DEPLOY_WORKFLOW = ".github/workflows/deploy.yml";
const STEP_INDENT = "      - ";
const MIGRATION_STEP = "Apply database migrations";
const GRANTS_STEP = "Grant the runtime database role";
const INSTALL_STEP = "Install the browser smoke check";
const IMAGE_STEP = "Build and publish the image";
const CANDIDATE_STEP = "Deploy the candidate without traffic";

function readWorkflow(): string {
  return readFileSync(join(process.cwd(), DEPLOY_WORKFLOW), "utf8");
}

function stepBlock(workflow: string, name: string): string {
  const lines = workflow.split("\n");
  const start = lines.findIndex(
    (line) => line === `${STEP_INDENT}name: ${name}`,
  );
  if (start === -1) return "";
  const block: string[] = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith(STEP_INDENT)) break;
    block.push(line);
  }
  return block.join("\n");
}

describe("Deploy workflow applies database migrations", () => {
  const workflow = readWorkflow();
  const migration = stepBlock(workflow, MIGRATION_STEP);

  it("runs the migrations with the direct migration credential, only for the current main commit", () => {
    expect(migration).toContain("run: npm run db:migrate");
    expect(migration).toContain(
      "DATABASE_URL: ${{ secrets.MIGRATION_DATABASE_URL }}",
    );
    expect(migration).toContain("steps.main.outputs.current == 'true'");
  });

  it("migrates after installing dependencies and before any image or revision is created", () => {
    const install = workflow.indexOf(`name: ${INSTALL_STEP}`);
    const migrate = workflow.indexOf(`name: ${MIGRATION_STEP}`);
    const image = workflow.indexOf(`name: ${IMAGE_STEP}`);
    const candidate = workflow.indexOf(`name: ${CANDIDATE_STEP}`);

    expect(install).toBeGreaterThan(-1);
    expect(migrate).toBeGreaterThan(install);
    expect(migrate).toBeLessThan(image);
    expect(migrate).toBeLessThan(candidate);
  });
});

describe("Deploy workflow grants the runtime database role", () => {
  const workflow = readWorkflow();
  const grants = stepBlock(workflow, GRANTS_STEP);

  it("grants with the migration credential to the runtime role, only for the current main commit", () => {
    expect(grants).toContain("run: npm run db:grants");
    expect(grants).toContain(
      "DATABASE_URL: ${{ secrets.MIGRATION_DATABASE_URL }}",
    );
    expect(grants).toContain("RUNTIME_DATABASE_ROLE: buzzscout_runtime");
    expect(grants).toContain("steps.main.outputs.current == 'true'");
  });

  it("grants after the migrations and before any image or revision is created", () => {
    const migrate = workflow.indexOf(`name: ${MIGRATION_STEP}`);
    const grant = workflow.indexOf(`name: ${GRANTS_STEP}`);
    const image = workflow.indexOf(`name: ${IMAGE_STEP}`);
    const candidate = workflow.indexOf(`name: ${CANDIDATE_STEP}`);

    expect(grant).toBeGreaterThan(migrate);
    expect(grant).toBeLessThan(image);
    expect(grant).toBeLessThan(candidate);
  });
});
