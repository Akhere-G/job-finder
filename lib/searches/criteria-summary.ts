import type { SearchCriteria } from "@/lib/search/criteria";
import {
  locationLabels,
  seniorityLabels,
  workModeLabels,
} from "@/lib/search/search-field-options";

function pluralYears(years: number): string {
  return `${years} ${years === 1 ? "year" : "years"} of experience`;
}

function salaryFloor({
  minSalary,
  salaryCurrency,
  salaryPeriod,
}: SearchCriteria): string | undefined {
  if (minSalary === undefined || !salaryCurrency || !salaryPeriod) return;
  const amount = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: salaryCurrency,
    maximumFractionDigits: 0,
  }).format(minSalary);
  return `From ${amount} per ${salaryPeriod}`;
}

export function summariseCriteria(criteria: SearchCriteria): string[] {
  const parts = [
    criteria.roles.join(", "),
    locationLabels[criteria.location] ?? criteria.location,
  ];
  if (criteria.workMode !== "unspecified") {
    parts.push(workModeLabels[criteria.workMode]);
  }
  if (criteria.yearsExperience !== undefined) {
    parts.push(pluralYears(criteria.yearsExperience));
  }
  if (criteria.seniority) parts.push(seniorityLabels[criteria.seniority]);
  const salary = salaryFloor(criteria);
  if (salary) parts.push(salary);
  if (criteria.skills?.length) {
    parts.push(`Skills: ${criteria.skills.join(", ")}`);
  }
  return parts;
}

export type CriteriaRow = { term: string; detail: string };

export function describeCriteria(criteria: SearchCriteria): CriteriaRow[] {
  const rows: CriteriaRow[] = [
    { term: "Roles", detail: criteria.roles.join(", ") },
    {
      term: "Location",
      detail: locationLabels[criteria.location] ?? criteria.location,
    },
  ];
  if (criteria.workMode !== "unspecified") {
    rows.push({ term: "Work mode", detail: workModeLabels[criteria.workMode] });
  }
  if (criteria.yearsExperience !== undefined) {
    rows.push({
      term: "Experience",
      detail: pluralYears(criteria.yearsExperience),
    });
  }
  if (criteria.seniority) {
    rows.push({ term: "Level", detail: seniorityLabels[criteria.seniority] });
  }
  const salary = salaryFloor(criteria);
  if (salary) rows.push({ term: "Salary", detail: salary });
  if (criteria.skills?.length) {
    rows.push({ term: "Skills", detail: criteria.skills.join(", ") });
  }
  return rows;
}
