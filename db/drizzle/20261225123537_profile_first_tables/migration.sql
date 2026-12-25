CREATE TYPE "job_insight_extractor" AS ENUM('rules', 'nova-micro');--> statement-breakpoint
CREATE TYPE "match_run_status" AS ENUM('pending', 'running', 'complete', 'failed');--> statement-breakpoint
CREATE TYPE "match_verdict" AS ENUM('strong_match', 'worth_a_look', 'might_not_be_a_fit');--> statement-breakpoint
CREATE TABLE "daily_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"match_run_id" uuid NOT NULL,
	"matched_on" date NOT NULL,
	"score" smallint NOT NULL,
	"verdict" "match_verdict" NOT NULL,
	"badges" jsonb DEFAULT '[]' NOT NULL,
	"reasons" jsonb DEFAULT '[]' NOT NULL,
	"scoring_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_matches_user_id_job_id_unique" UNIQUE("user_id","job_id"),
	CONSTRAINT "daily_matches_score_range" CHECK ("score" BETWEEN 0 AND 100),
	CONSTRAINT "daily_matches_badges_array" CHECK (jsonb_typeof("badges") = 'array'),
	CONSTRAINT "daily_matches_reasons_array" CHECK (jsonb_typeof("reasons") = 'array')
);
--> statement-breakpoint
CREATE TABLE "job_insights" (
	"job_id" uuid PRIMARY KEY,
	"required_skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"nice_to_have_skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"requirements" text[] DEFAULT '{}'::text[] NOT NULL,
	"min_years_required" smallint,
	"seniority_hint" "seniority",
	"input_hash" char(64) NOT NULL,
	"extractor" "job_insight_extractor" NOT NULL,
	"extracted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "job_insights_required_skills_count" CHECK (cardinality("required_skills") <= 15),
	CONSTRAINT "job_insights_nice_to_have_skills_count" CHECK (cardinality("nice_to_have_skills") <= 15),
	CONSTRAINT "job_insights_requirements_count" CHECK (cardinality("requirements") <= 8),
	CONSTRAINT "job_insights_min_years_range" CHECK ("min_years_required" BETWEEN 0 AND 50)
);
--> statement-breakpoint
CREATE TABLE "match_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"run_date" date NOT NULL,
	"status" "match_run_status" DEFAULT 'pending'::"match_run_status" NOT NULL,
	"lease_expires_at" timestamp with time zone,
	"profile_version" integer NOT NULL,
	"scoring_method" "scoring_method",
	"scoring_version" text,
	"candidate_count" integer,
	"result_count" integer,
	"error_code" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	CONSTRAINT "match_runs_user_id_run_date_unique" UNIQUE("user_id","run_date"),
	CONSTRAINT "match_runs_profile_version_positive" CHECK ("profile_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "profile_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"company" text,
	"description" text DEFAULT '' NOT NULL,
	"start_month" date NOT NULL,
	"end_month" date,
	"is_current" boolean DEFAULT false NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_experiences_user_id_position_unique" UNIQUE("user_id","position"),
	CONSTRAINT "profile_experiences_position_range" CHECK ("position" BETWEEN 0 AND 19),
	CONSTRAINT "profile_experiences_title_length" CHECK (char_length("title") BETWEEN 1 AND 120),
	CONSTRAINT "profile_experiences_company_length" CHECK (char_length("company") BETWEEN 1 AND 120),
	CONSTRAINT "profile_experiences_description_length" CHECK (char_length("description") <= 2000),
	CONSTRAINT "profile_experiences_skills_count" CHECK (cardinality("skills") <= 30),
	CONSTRAINT "profile_experiences_start_month" CHECK (extract(day from "start_month") = 1),
	CONSTRAINT "profile_experiences_end_month" CHECK (extract(day from "end_month") = 1),
	CONSTRAINT "profile_experiences_end_or_current" CHECK (("is_current" AND "end_month" IS NULL) OR (NOT "is_current" AND "end_month" IS NOT NULL)),
	CONSTRAINT "profile_experiences_end_after_start" CHECK ("end_month" >= "start_month")
);
--> statement-breakpoint
CREATE TABLE "profile_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_projects_user_id_position_unique" UNIQUE("user_id","position"),
	CONSTRAINT "profile_projects_position_range" CHECK ("position" BETWEEN 0 AND 9),
	CONSTRAINT "profile_projects_name_length" CHECK (char_length("name") BETWEEN 1 AND 120),
	CONSTRAINT "profile_projects_description_length" CHECK (char_length("description") <= 1000),
	CONSTRAINT "profile_projects_skills_count" CHECK (cardinality("skills") <= 20)
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "job_location_keys" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "target_roles" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "minimum_pay" integer;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "pay_currency" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "pay_period" "salary_period";--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "home_town_key" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "max_distance_miles" smallint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "work_modes" "work_mode"[] DEFAULT '{}'::"work_mode"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "extra_skills" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "daily_matches_user_id_matched_on_idx" ON "daily_matches" ("user_id","matched_on" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "daily_matches_match_run_id_idx" ON "daily_matches" ("match_run_id");--> statement-breakpoint
CREATE INDEX "daily_matches_job_id_idx" ON "daily_matches" ("job_id");--> statement-breakpoint
CREATE INDEX "match_runs_run_date_idx" ON "match_runs" ("run_date");--> statement-breakpoint
CREATE INDEX "match_runs_open_lease_idx" ON "match_runs" ("status","lease_expires_at") WHERE "status" IN ('pending', 'running');--> statement-breakpoint
ALTER TABLE "daily_matches" ADD CONSTRAINT "daily_matches_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "daily_matches" ADD CONSTRAINT "daily_matches_job_id_jobs_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "daily_matches" ADD CONSTRAINT "daily_matches_match_run_id_match_runs_id_fkey" FOREIGN KEY ("match_run_id") REFERENCES "match_runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_insights" ADD CONSTRAINT "job_insights_job_id_jobs_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "match_runs" ADD CONSTRAINT "match_runs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profile_experiences" ADD CONSTRAINT "profile_experiences_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profile_projects" ADD CONSTRAINT "profile_projects_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_target_roles_count" CHECK (cardinality("target_roles") <= 5);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_pay_all_or_none" CHECK (num_nonnulls("minimum_pay", "pay_currency", "pay_period") IN (0, 3));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_minimum_pay_range" CHECK ("minimum_pay" BETWEEN 1 AND 10000000);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_pay_currency_allowed" CHECK ("pay_currency" IN ('GBP'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_pay_period_allowed" CHECK ("pay_period" IN ('year', 'day'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_max_distance_allowed" CHECK ("max_distance_miles" IN (10, 25, 50, 100));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_work_modes_wanted" CHECK (NOT ('unspecified' = ANY("work_modes")));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_extra_skills_count" CHECK (cardinality("extra_skills") <= 30);