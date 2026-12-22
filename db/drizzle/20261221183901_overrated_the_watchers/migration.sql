CREATE TYPE "scoring_method" AS ENUM('rules', 'hybrid');--> statement-breakpoint
CREATE TYPE "search_run_status" AS ENUM('pending', 'running', 'complete', 'failed', 'superseded');--> statement-breakpoint
CREATE TYPE "search_run_trigger" AS ENUM('created', 'criteria_changed', 'on_demand', 'profile_changed', 'scheduled');--> statement-breakpoint
CREATE TABLE "job_matches" (
	"search_run_id" uuid,
	"job_id" uuid,
	"rank" smallint NOT NULL,
	"final_score" smallint NOT NULL,
	"score_breakdown" jsonb,
	"reasons" text[] NOT NULL,
	"missing_information" text[] NOT NULL,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "job_matches_pkey" PRIMARY KEY("search_run_id","job_id"),
	CONSTRAINT "job_matches_search_run_id_rank_unique" UNIQUE("search_run_id","rank"),
	CONSTRAINT "job_matches_rank_positive" CHECK ("rank" >= 1),
	CONSTRAINT "job_matches_final_score_range" CHECK ("final_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "search_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"saved_search_id" uuid NOT NULL,
	"trigger" "search_run_trigger" NOT NULL,
	"idempotency_key" text NOT NULL UNIQUE,
	"run_date" date,
	"criteria_version" integer NOT NULL,
	"criteria_snapshot" jsonb NOT NULL,
	"profile_version" integer,
	"scoring_method" "scoring_method",
	"scoring_version" text,
	"status" "search_run_status" DEFAULT 'pending'::"search_run_status" NOT NULL,
	"lease_expires_at" timestamp with time zone,
	"candidate_count" integer,
	"result_count" integer,
	"partial_coverage" boolean DEFAULT false NOT NULL,
	"error_code" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "latest_search_run_id" uuid;--> statement-breakpoint
CREATE INDEX "job_matches_job_id_idx" ON "job_matches" ("job_id");--> statement-breakpoint
CREATE INDEX "search_runs_saved_search_id_requested_at_idx" ON "search_runs" ("saved_search_id","requested_at" DESC);--> statement-breakpoint
CREATE INDEX "search_runs_open_lease_idx" ON "search_runs" ("status","lease_expires_at") WHERE "status" IN ('pending', 'running');--> statement-breakpoint
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_search_run_id_search_runs_id_fkey" FOREIGN KEY ("search_run_id") REFERENCES "search_runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_job_id_jobs_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_latest_search_run_id_search_runs_id_fkey" FOREIGN KEY ("latest_search_run_id") REFERENCES "search_runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "search_runs" ADD CONSTRAINT "search_runs_saved_search_id_saved_searches_id_fkey" FOREIGN KEY ("saved_search_id") REFERENCES "saved_searches"("id") ON DELETE CASCADE;