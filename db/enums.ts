import { pgEnum } from "drizzle-orm/pg-core";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
} from "../lib/domain/application-transitions";
import {
  MATCH_RUN_STATUSES,
  MATCH_VERDICTS,
} from "../lib/domain/daily-match-limits";
import { EMPLOYMENT_TYPES } from "../lib/domain/employment-type";
import {
  COMPANY_SIZE_BANDS,
  EMPLOYER_SECTORS,
} from "../lib/domain/employer-profile";
import { JOB_INSIGHT_EXTRACTORS } from "../lib/domain/job-insight-limits";

export const providerEnum = pgEnum("provider", [
  "greenhouse",
  "lever",
  "ashby",
]);
export const workModeEnum = pgEnum("work_mode", [
  "remote",
  "hybrid",
  "in_office",
  "unspecified",
]);
export const locationScopeEnum = pgEnum("location_scope", [
  "uk",
  "remote_uk_eligible",
  "non_uk",
  "unknown",
]);
export const salaryPeriodEnum = pgEnum("salary_period", [
  "year",
  "day",
  "hour",
]);
export const seniorityEnum = pgEnum("seniority", [
  "intern",
  "junior",
  "mid",
  "senior",
  "lead",
  "unknown",
]);
export const employmentTypeEnum = pgEnum("employment_type", EMPLOYMENT_TYPES);
export const fetchStatusEnum = pgEnum("fetch_status", ["ok", "error"]);
export const scoringMethodEnum = pgEnum("scoring_method", ["rules", "hybrid"]);
export const applicationStatusEnum = pgEnum(
  "application_status",
  APPLICATION_STATUSES,
);
export const reviewStateEnum = pgEnum("review_state", REVIEW_STATES);
export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "sent",
  "failed",
  "suppressed",
]);
export const notificationChannelEnum = pgEnum("notification_channel", [
  "email",
]);
export const matchRunStatusEnum = pgEnum(
  "match_run_status",
  MATCH_RUN_STATUSES,
);
export const matchVerdictEnum = pgEnum("match_verdict", MATCH_VERDICTS);
export const jobInsightExtractorEnum = pgEnum(
  "job_insight_extractor",
  JOB_INSIGHT_EXTRACTORS,
);
export const employerSectorEnum = pgEnum("employer_sector", EMPLOYER_SECTORS);
export const companySizeBandEnum = pgEnum(
  "company_size_band",
  COMPANY_SIZE_BANDS,
);
