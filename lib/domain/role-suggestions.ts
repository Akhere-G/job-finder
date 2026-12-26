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

function normalise(text: string): string {
  return text.trim().toLowerCase().replaceAll("-", " ").replace(/\s+/g, " ");
}

function compact(text: string): string {
  return text.replaceAll(" ", "");
}

function matchesFromWord(phrase: string, query: string): number | null {
  const words = phrase.split(" ");
  for (let index = 0; index < words.length; index++) {
    const rest = words.slice(index).join(" ");
    if (rest.startsWith(query) || compact(rest).startsWith(compact(query))) {
      return index;
    }
  }
  return null;
}

function matchPosition(
  suggestion: RoleSuggestion,
  query: string,
): number | null {
  const fromTitle = matchesFromWord(normalise(suggestion.title), query);
  if (fromTitle !== null) return fromTitle;
  for (const alias of suggestion.aliases ?? []) {
    if (matchesFromWord(normalise(alias), query) !== null) return 1;
  }
  return null;
}

export function suggestRoles(
  typed: string,
  chosen: readonly string[],
): string[] {
  const query = normalise(typed);
  if (!query) return [];
  const taken = new Set<string>();
  for (const role of chosen) taken.add(normalise(role));

  const leading: string[] = [];
  const others: string[] = [];
  for (const suggestion of ROLE_SUGGESTIONS) {
    if (taken.has(normalise(suggestion.title))) continue;
    const position = matchPosition(suggestion, query);
    if (position === 0) leading.push(suggestion.title);
    if (position !== null && position > 0) others.push(suggestion.title);
  }
  return [...leading, ...others].slice(0, MAX_ROLE_SUGGESTIONS);
}
