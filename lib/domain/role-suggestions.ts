import { suggestFrom, type SuggestionEntry } from "./suggestions";

export type RoleSuggestion = { title: string; aliases?: readonly string[] };

export const MAX_ROLE_SUGGESTIONS = 8;

export const ROLE_SUGGESTIONS: readonly RoleSuggestion[] = [
  { title: "Software Engineer", aliases: ["swe"] },
  { title: "Frontend Engineer" },
  { title: "Frontend Developer" },
  { title: "Backend Engineer" },
  { title: "Backend Developer" },
  { title: "Full Stack Engineer", aliases: ["fullstack"] },
  { title: "Full Stack Developer", aliases: ["fullstack"] },
  { title: "Web Developer" },
  { title: "Mobile Engineer" },
  { title: "iOS Engineer" },
  { title: "Android Engineer" },
  { title: "React Developer" },
  { title: "JavaScript Developer" },
  { title: "TypeScript Developer" },
  { title: "Python Developer" },
  { title: "Java Developer" },
  { title: "Go Developer", aliases: ["golang"] },
  { title: ".NET Developer", aliases: ["dotnet", "c#"] },
  { title: "Data Engineer" },
  { title: "Data Scientist" },
  { title: "Data Analyst" },
  { title: "Analytics Engineer" },
  { title: "Machine Learning Engineer", aliases: ["ml", "mle"] },
  { title: "AI Engineer" },
  { title: "DevOps Engineer" },
  { title: "Platform Engineer" },
  { title: "Site Reliability Engineer", aliases: ["sre"] },
  { title: "Cloud Engineer" },
  { title: "Infrastructure Engineer" },
  { title: "Security Engineer", aliases: ["cyber security"] },
  { title: "QA Engineer", aliases: ["quality assurance", "tester"] },
  { title: "Test Automation Engineer", aliases: ["sdet"] },
  { title: "Embedded Software Engineer" },
  { title: "Solutions Architect" },
  { title: "Software Architect" },
  { title: "Tech Lead", aliases: ["technical lead"] },
  { title: "Engineering Manager", aliases: ["em"] },
  { title: "Product Manager", aliases: ["pm"] },
  { title: "Technical Product Manager" },
  { title: "Product Designer" },
  { title: "UX Designer", aliases: ["user experience"] },
  { title: "UI Designer", aliases: ["user interface"] },
  { title: "UX Researcher" },
  { title: "IT Support Engineer", aliases: ["helpdesk"] },
  { title: "Systems Administrator", aliases: ["sysadmin"] },
  { title: "Network Engineer" },
  { title: "Database Administrator", aliases: ["dba"] },
];

const ROLE_ENTRIES: readonly SuggestionEntry[] = ROLE_SUGGESTIONS.map(
  (suggestion) => ({
    label: suggestion.title,
    aliases: suggestion.aliases ?? [],
  }),
);

export function suggestRoles(
  typed: string,
  chosen: readonly string[],
): string[] {
  return suggestFrom(ROLE_ENTRIES, typed, chosen, MAX_ROLE_SUGGESTIONS);
}
