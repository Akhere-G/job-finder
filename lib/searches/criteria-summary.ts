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
