import { normaliseText } from "./normalise-text";
import { containsPhrase, phrasePattern } from "./text-match";

export type RoleFamilyId =
  | "backend"
  | "frontend"
  | "full_stack"
  | "mobile"
  | "data_engineering"
  | "data_science"
  | "ml_ai"
  | "platform"
  | "security"
  | "qa"
  | "product"
  | "design"
  | "it_support";

export type RoleFamily = {
  id: RoleFamilyId;
  label: string;
  synonyms: readonly string[];
};

export type RoleTitleMatch =
  { kind: "exact" } | { kind: "family"; family: RoleFamily } | { kind: "none" };

const GENERIC_SOFTWARE_TITLES = [
  "software engineer",
  "software developer",
  "programmer",
] as const;

export const ROLE_FAMILIES: readonly RoleFamily[] = [
  {
    id: "backend",
    label: "Backend",
    synonyms: [
      "backend",
      "back-end",
      "back end",
      "server-side",
      "api engineer",
      "api developer",
      ...GENERIC_SOFTWARE_TITLES,
    ],
  },
  {
    id: "frontend",
    label: "Frontend",
    synonyms: [
      "frontend",
      "front-end",
      "front end",
      "web developer",
      "web engineer",
      "ui engineer",
      "ui developer",
      ...GENERIC_SOFTWARE_TITLES,
    ],
  },
  {
    id: "full_stack",
    label: "Full-stack",
    synonyms: [
      "full stack",
      "full-stack",
      "fullstack",
      ...GENERIC_SOFTWARE_TITLES,
    ],
  },
  {
    id: "mobile",
    label: "Mobile",
    synonyms: [
      "mobile",
      "ios",
      "android",
      "react native",
      "flutter",
      "swift developer",
      "kotlin developer",
    ],
  },
  {
    id: "data_engineering",
    label: "Data engineering",
    synonyms: [
      "data engineer",
      "data engineering",
      "analytics engineer",
      "data platform",
      "etl developer",
      "big data",
    ],
  },
  {
    id: "data_science",
    label: "Data science",
    synonyms: [
      "data scientist",
      "data science",
      "data analyst",
      "data analytics",
      "quantitative analyst",
      "decision scientist",
    ],
  },
  {
    id: "ml_ai",
    label: "ML/AI",
    synonyms: [
      "machine learning",
      "ml",
      "mlops",
      "ai engineer",
      "ai researcher",
      "artificial intelligence",
      "applied scientist",
      "research scientist",
      "deep learning",
      "computer vision",
    ],
  },
  {
    id: "platform",
    label: "Platform, DevOps and SRE",
    synonyms: [
      "platform engineer",
      "devops",
      "site reliability",
      "sre",
      "infrastructure engineer",
      "cloud engineer",
      "network engineer",
      "release engineer",
      "systems administrator",
    ],
  },
  {
    id: "security",
    label: "Security",
    synonyms: [
      "security engineer",
      "security analyst",
      "security architect",
      "security operations",
      "application security",
      "information security",
      "cyber security",
      "cybersecurity",
      "penetration tester",
    ],
  },
  {
    id: "qa",
    label: "QA and testing",
    synonyms: [
      "qa",
      "quality assurance",
      "test engineer",
      "test automation",
      "software tester",
      "automation tester",
      "sdet",
    ],
  },
  {
    id: "product",
    label: "Product",
    synonyms: ["product manager", "product owner", "product management"],
  },
  {
    id: "design",
    label: "Design",
    synonyms: [
      "product designer",
      "ux designer",
      "ui designer",
      "ux",
      "interaction designer",
      "visual designer",
      "service designer",
      "design researcher",
      "user researcher",
    ],
  },
  {
    id: "it_support",
    label: "IT support",
    synonyms: [
      "it support",
      "support engineer",
      "service desk",
      "help desk",
      "helpdesk",
      "desktop support",
      "it technician",
    ],
  },
];

const FAMILY_PATTERNS: readonly { family: RoleFamily; patterns: RegExp[] }[] =
  ROLE_FAMILIES.map((family) => ({
    family,
    patterns: family.synonyms.map(phrasePattern),
  }));

function familiesOf(normalisedTitle: string): RoleFamily[] {
  const families: RoleFamily[] = [];
  for (const { family, patterns } of FAMILY_PATTERNS) {
    if (patterns.some((pattern) => pattern.test(normalisedTitle))) {
      families.push(family);
    }
  }
  return families;
}

export function familiesForTitle(title: string): RoleFamilyId[] {
  const ids: RoleFamilyId[] = [];
  for (const family of familiesOf(normaliseText(title))) ids.push(family.id);
  return ids;
}

export function matchRoleTitle(role: string, jobTitle: string): RoleTitleMatch {
  const normalisedRole = normaliseText(role);
  const normalisedTitle = normaliseText(jobTitle);
  if (containsPhrase(normalisedTitle, normalisedRole)) return { kind: "exact" };

  const titleFamilies = new Set(familiesForTitle(jobTitle));
  if (titleFamilies.size === 0) return { kind: "none" };
  for (const family of familiesOf(normalisedRole)) {
    if (titleFamilies.has(family.id)) return { kind: "family", family };
  }
  return { kind: "none" };
}

export function titleSearchTerms(roles: readonly string[]): string[] {
  const terms = new Set<string>();
  for (const role of roles) {
    const normalisedRole = normaliseText(role);
    terms.add(normalisedRole);
    for (const family of familiesOf(normalisedRole)) {
      for (const synonym of family.synonyms) terms.add(synonym);
    }
  }
  return [...terms];
}
