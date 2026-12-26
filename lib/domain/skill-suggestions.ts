import { SKILLS } from "./skills-dictionary";
import { suggestFrom, type SuggestionEntry } from "./suggestions";

export const MAX_SKILL_SUGGESTIONS = 8;

const SKILL_ENTRIES: readonly SuggestionEntry[] = SKILLS.map((entry) => ({
  label: entry.name,
  aliases: [...entry.aliases, ...entry.exactCase],
}));

export function suggestSkills(
  typed: string,
  chosen: readonly string[],
): string[] {
  return suggestFrom(SKILL_ENTRIES, typed, chosen, MAX_SKILL_SUGGESTIONS);
}
