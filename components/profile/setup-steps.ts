export type SetupStep = { label: string; nextLabel: string };

export const SETUP_STEPS: readonly SetupStep[] = [
  { label: "What you're looking for", nextLabel: "Next: experience" },
  { label: "Experience", nextLabel: "Next: projects" },
  { label: "Projects", nextLabel: "Next: preferences" },
  { label: "Preferences (optional)", nextLabel: "Save profile" },
];

const LOOKING_FOR_STEP = 0;
const EXPERIENCE_STEP = 1;
const PROJECTS_STEP = 2;
const PREFERENCES_STEP = 3;
const PREFERENCE_FIELDS = new Set([
  "desiredSectors",
  "unwantedSectors",
  "companyValues",
  "companySizes",
  "needsVisaSponsorship",
  "employmentTypes",
]);

function stepForField(name: string): number {
  const [field] = name.split(".");
  if (PREFERENCE_FIELDS.has(field)) return PREFERENCES_STEP;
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
