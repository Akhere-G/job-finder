import type { SearchCriteria, SearchRole } from "@/lib/search/criteria";
import { MAX_REASONS, type Rank } from "@/lib/search/job-ranker";
import { normaliseText } from "../normalise-text";
import { matchRoleTitle } from "../role-families";
import { MAX_SCORE, MIN_SCORE } from "../score-range";
import { toDatabaseWorkMode } from "../work-mode";
import { locationFit } from "./location-fit";
import { recency } from "./recency";
import { salaryFit } from "./salary-fit";
import { byStrength, selectReasons } from "./select-reasons";
import { seniorityFit } from "./seniority-fit";
import { skillCoverage } from "./skill-coverage";
import type {
  Contribution,
  RulesV2Weights,
  ScorableJob,
} from "./scoring-types";

const NO_CONFIRMED_MATCHES = "No confirmed matches for your search criteria";
const listFormat = new Intl.ListFormat("en-GB");

type TitleMatch = { role: SearchRole; contribution: Contribution };

function titleMatch(
  roles: readonly SearchRole[],
  jobTitle: string,
  weights: RulesV2Weights,
): TitleMatch | undefined {
  let exact: SearchRole | undefined;
  let family: TitleMatch | undefined;
  for (const role of roles) {
    const match = matchRoleTitle(role.title, jobTitle);
    if (match.kind === "exact") {
      const longer =
        !exact ||
        normaliseText(role.title).length > normaliseText(exact.title).length;
      if (longer) exact = role;
    } else if (match.kind === "family" && !family) {
      family = {
        role,
        contribution: {
          feature: "title",
          points: weights.familyTitle,
          reason: `Related ${match.family.label} role to ${role.title}`,
        },
      };
    }
  }
  if (!exact) return family;
  return {
    role: exact,
    contribution: {
      feature: "title",
      points: weights.exactTitle,
      reason: `Title matches ${exact.title}`,
      confirms: "role",
    },
  };
}

function workModeFit(
  criteria: SearchCriteria,
  job: ScorableJob,
  weights: RulesV2Weights,
): Contribution | undefined {
  if (criteria.workMode === "unspecified") return;
  if (job.workMode !== toDatabaseWorkMode(criteria.workMode)) return;
  return {
    feature: "work_mode",
    points: weights.workMode,
    reason: "Matches your preferred work mode",
    confirms: "work mode",
  };
}

function locationContribution(
  criteria: SearchCriteria,
  job: ScorableJob,
  weights: RulesV2Weights,
): { contribution?: Contribution; missing?: string } {
  const { verdict, detail } = locationFit(criteria, job);
  if (verdict === "not_stated") return { missing: detail };
  if (verdict === "matches") {
    const [place] = job.locationPlaces;
    const namesPlace = criteria.location === "uk" && place !== undefined;
    return {
      contribution: {
        feature: "location",
        points: weights.location,
        reason: namesPlace ? `Listed location includes ${place}` : detail,
        confirms: "location",
      },
    };
  }
  if (verdict === "partial") {
    return {
      contribution: {
        feature: "location",
        points: weights.partialLocation,
        reason: detail,
      },
    };
  }
  return {};
}

function summarise(contributions: readonly Contribution[]): string {
  const confirmed: string[] = [];
  for (const contribution of byStrength(contributions)) {
    if (contribution.confirms && !confirmed.includes(contribution.confirms)) {
      confirmed.push(contribution.confirms);
    }
  }
  if (confirmed.length) {
    return `Matches your ${listFormat.format(confirmed.slice(0, MAX_REASONS))}`;
  }
  const location = contributions.find(
    (contribution) => contribution.feature === "location",
  );
  return location?.reason ?? NO_CONFIRMED_MATCHES;
}

export function scoreJobV2(
  criteria: SearchCriteria,
  job: ScorableJob,
  weights: RulesV2Weights,
  now: Date,
): Rank {
  const contributions: Contribution[] = [];
  const notes: string[] = [];
  const add = (contribution: Contribution | undefined) => {
    if (contribution) contributions.push(contribution);
  };

  const title = titleMatch(criteria.roles, job.title, weights);
  add(title?.contribution);
  const seniority =
    title &&
    seniorityFit(
      title.role.yearsExperience,
      job.seniority,
      title.role.title,
      weights,
    );
  add(seniority);

  const location = locationContribution(criteria, job, weights);
  add(location.contribution);
  if (location.missing) notes.push(location.missing);

  if (job.workMode === "unspecified") notes.push("Work mode not listed");
  add(workModeFit(criteria, job, weights));

  if (job.seniority === "unknown") notes.push("Job seniority unknown");

  const salary = salaryFit(criteria, job, weights);
  add(salary.contribution);
  if (salary.missing) notes.push(salary.missing);

  if (!job.description?.trim()) notes.push("Job description not listed");
  if (criteria.skills?.length) {
    add(skillCoverage(criteria.skills, job, weights));
  }

  add(recency(job, now, weights));

  const missingInformation = seniority?.gap ? [seniority.gap, ...notes] : notes;
  const total =
    contributions.reduce((sum, contribution) => sum + contribution.points, 0) -
    missingInformation.length * weights.missingInformationPenalty;
  return {
    score: Math.max(MIN_SCORE, Math.min(total, MAX_SCORE)),
    fitSummary: summarise(contributions),
    reasons: selectReasons(contributions, MAX_REASONS),
    missingInformation,
  };
}
