import type { SearchCriteria } from "./criteria";
import type { Rank } from "./job-ranker";
import type { SearchSort } from "./result-view";

type SortableJob = {
  id: string;
  firstSeenAt: Date;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
};

export type SortableItem = {
  job: SortableJob;
  rank: Pick<Rank, "score">;
  distanceMiles?: number | null;
};
export type SalaryBasis = Pick<
  SearchCriteria,
  "salaryCurrency" | "salaryPeriod"
>;
type Compare = (a: SortableItem, b: SortableItem) => number;

const DEFAULT_SALARY_CURRENCY = "GBP";
const DEFAULT_SALARY_PERIOD = "year";

function byNewest(a: SortableItem, b: SortableItem) {
  return (
    b.job.firstSeenAt.getTime() - a.job.firstSeenAt.getTime() ||
    a.job.id.localeCompare(b.job.id)
  );
}

function byBestMatch(a: SortableItem, b: SortableItem) {
  return b.rank.score - a.rank.score || byNewest(a, b);
}

function comparableSalary(job: SortableJob, basis: SalaryBasis) {
  const currency = basis.salaryCurrency ?? DEFAULT_SALARY_CURRENCY;
  const period = basis.salaryPeriod ?? DEFAULT_SALARY_PERIOD;
  if (job.salaryCurrency !== currency || job.salaryPeriod !== period) return;
  return job.salaryMax ?? job.salaryMin ?? undefined;
}

function byHighestSalary(basis: SalaryBasis): Compare {
  return (a, b) => {
    const salaryA = comparableSalary(a.job, basis);
    const salaryB = comparableSalary(b.job, basis);
    if (salaryA !== undefined && salaryB !== undefined && salaryA !== salaryB) {
      return salaryB - salaryA;
    }
    if (salaryA === undefined && salaryB !== undefined) return 1;
    if (salaryA !== undefined && salaryB === undefined) return -1;
    return byBestMatch(a, b);
  };
}

function byClosest(a: SortableItem, b: SortableItem) {
  const milesA = a.distanceMiles ?? null;
  const milesB = b.distanceMiles ?? null;
  if (milesA !== null && milesB !== null && milesA !== milesB) {
    return milesA - milesB;
  }
  if (milesA === null && milesB !== null) return 1;
  if (milesA !== null && milesB === null) return -1;
  return byBestMatch(a, b);
}

export function sortRankedJobs<Item extends SortableItem>(
  items: readonly Item[],
  sort: SearchSort,
  basis: SalaryBasis,
): Item[] {
  const compare: Record<SearchSort, Compare> = {
    best: byBestMatch,
    newest: byNewest,
    salary: byHighestSalary(basis),
    closest: byClosest,
  };
  return [...items].sort(compare[sort]);
}
