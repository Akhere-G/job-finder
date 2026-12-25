import { pluralYears } from "@/lib/domain/plural-years";
import type { SearchCriteria, SearchRole } from "@/lib/search/criteria";
import {
  locationLabels,
  seniorityLabels,
  workModeLabels,
} from "@/lib/search/search-field-options";

function roleLabel(role: SearchRole): string {
  return role.yearsExperience === undefined
    ? role.title
    : `${role.title} (${pluralYears(role.yearsExperience)})`;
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
    criteria.roles.map(roleLabel).join(", "),
    locationLabels[criteria.location] ?? criteria.location,
  ];
  if (criteria.workMode !== "unspecified") {
    parts.push(workModeLabels[criteria.workMode]);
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
    { term: "Roles", detail: criteria.roles.map(roleLabel).join(", ") },
    {
      term: "Location",
      detail: locationLabels[criteria.location] ?? criteria.location,
    },
  ];
  if (criteria.workMode !== "unspecified") {
    rows.push({ term: "Work mode", detail: workModeLabels[criteria.workMode] });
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
