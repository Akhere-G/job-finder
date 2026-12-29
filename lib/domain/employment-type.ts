import { buildWordMatcher, matchesAnyWord } from "./word-matcher";

export const EMPLOYMENT_TYPES = ["permanent", "contract", "unknown"] as const;
export const KNOWN_EMPLOYMENT_TYPES = ["permanent", "contract"] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type KnownEmploymentType = (typeof KNOWN_EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS = {
  permanent: "Permanent",
  contract: "Contract",
} satisfies Record<KnownEmploymentType, string>;

const TITLE_CONTRACT_TERMS = [
  "contract",
  "contractor",
  "ftc",
  "fixed term",
  "fixed-term",
  "freelance",
  "interim",
  "temporary",
  "maternity cover",
];
const TITLE_PERMANENT_TERMS = ["permanent", "perm"];
const DESCRIPTION_CONTRACT_TERMS = [
  "ftc",
  "fixed term",
  "fixed-term",
  "ir35",
  "day rate",
  "contract role",
  "contract position",
  "month contract",
  "months contract",
  "month-contract",
  "freelance",
  "contractor",
];
const DESCRIPTION_PERMANENT_TERMS = [
  "permanent role",
  "permanent position",
  "permanent contract",
  "permanent, full-time",
  "permanent full-time",
  "permanent hire",
  "permanent hires",
];
const CONTRACT_PAY_PERIODS = new Set(["day", "hour"]);

const TITLE_CONTRACT = buildWordMatcher(TITLE_CONTRACT_TERMS);
const TITLE_PERMANENT = buildWordMatcher(TITLE_PERMANENT_TERMS);
const DESCRIPTION_CONTRACT = buildWordMatcher(DESCRIPTION_CONTRACT_TERMS);
const DESCRIPTION_PERMANENT = buildWordMatcher(DESCRIPTION_PERMANENT_TERMS);

export type EmploymentTypeEvidence = {
  title: string;
  description: string | null;
  salaryPeriod: string | null;
};

function fromDescription(description: string): EmploymentType {
  const contract = matchesAnyWord(DESCRIPTION_CONTRACT, description);
  const permanent = matchesAnyWord(DESCRIPTION_PERMANENT, description);
  if (contract === permanent) return "unknown";
  return contract ? "contract" : "permanent";
}

export function classifyEmploymentType({
  title,
  description,
  salaryPeriod,
}: EmploymentTypeEvidence): EmploymentType {
  if (matchesAnyWord(TITLE_CONTRACT, title)) return "contract";
  if (matchesAnyWord(TITLE_PERMANENT, title)) return "permanent";
  if (salaryPeriod !== null && CONTRACT_PAY_PERIODS.has(salaryPeriod)) {
    return "contract";
  }
  if (!description) return "unknown";
  return fromDescription(description);
}
