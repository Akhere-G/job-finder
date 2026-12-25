export type SetupStep = { label: string; nextLabel: string };

export const SETUP_STEPS: readonly SetupStep[] = [
  { label: "What you're looking for", nextLabel: "Next: experience" },
  { label: "Experience", nextLabel: "Next: projects" },
  { label: "Projects", nextLabel: "Save profile" },
];

const EXPERIENCE_STEP = 1;
const PROJECTS_STEP = 2;
const LOOKING_FOR_STEP = 0;

function stepForField(name: string): number {
  if (name.startsWith("experiences")) return EXPERIENCE_STEP;
  if (name.startsWith("projects") || name === "extraSkills") {
    return PROJECTS_STEP;
  }
  return LOOKING_FOR_STEP;
}

export function firstStepWithError(names: readonly string[]): number | null {
  let earliest: number | null = null;
  for (const name of names) {
    const step = stepForField(name);
    if (earliest === null || step < earliest) earliest = step;
  }
  return earliest;
}
