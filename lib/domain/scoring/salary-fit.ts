import type {
  Contribution,
  RulesV2Weights,
  ScorableJob,
} from "./scoring-types";

type SalaryCriteria = {
  minSalary?: number;
  salaryCurrency?: string;
  salaryPeriod?: string;
};
type SalaryJob = Pick<
  ScorableJob,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod"
>;

export function salaryFit(
  criteria: SalaryCriteria,
  job: SalaryJob,
  weights: RulesV2Weights,
): { contribution?: Contribution; missing?: string } {
  if (job.salaryMin === null && job.salaryMax === null) {
    return { missing: "Salary not listed" };
  }
  if (criteria.minSalary === undefined) return {};
  if (
    job.salaryCurrency !== criteria.salaryCurrency ||
    job.salaryPeriod !== criteria.salaryPeriod
  ) {
    return {
      missing: "Salary not comparable in your chosen currency and period",
    };
  }
  if (job.salaryMin !== null && job.salaryMin >= criteria.minSalary) {
    return {
      contribution: {
        feature: "salary",
        points: weights.salaryMeets,
        reason: "Listed salary meets your minimum",
        confirms: "salary",
      },
    };
  }
  if (job.salaryMax !== null && job.salaryMax >= criteria.minSalary) {
    return {
      contribution: {
        feature: "salary",
        points: weights.salaryNear,
        reason: "Top of the listed range meets your minimum",
      },
    };
  }
  if (job.salaryMin === null) return { missing: "Salary minimum not listed" };
  return {};
}
