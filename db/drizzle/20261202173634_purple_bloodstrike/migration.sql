CREATE TYPE "company_size_band" AS ENUM('micro', 'small', 'medium', 'large', 'unknown');--> statement-breakpoint
CREATE TYPE "employment_type" AS ENUM('permanent', 'contract', 'unknown');--> statement-breakpoint
CREATE TYPE "fetch_status" AS ENUM('ok', 'error');--> statement-breakpoint
CREATE TYPE "location_scope" AS ENUM('uk', 'remote_uk_eligible', 'non_uk', 'unknown');--> statement-breakpoint
CREATE TYPE "provider" AS ENUM('greenhouse', 'lever', 'ashby');--> statement-breakpoint
CREATE TYPE "salary_period" AS ENUM('year', 'day', 'hour');--> statement-breakpoint
CREATE TYPE "seniority" AS ENUM('intern', 'junior', 'mid', 'senior', 'lead', 'unknown');--> statement-breakpoint
CREATE TYPE "work_mode" AS ENUM('remote', 'hybrid', 'in_office', 'unspecified');--> statement-breakpoint
CREATE TABLE "employer_boards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"employer_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"region" text DEFAULT 'global' NOT NULL,
	"board_token" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"disabled_reason" text,
	"last_attempt_at" timestamp with time zone,
	"last_successful_fetch_at" timestamp with time zone,
	"last_fetch_status" "fetch_status",
	"last_fetch_error" text,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"fetch_lease_expires_at" timestamp with time zone,
	"fetch_lease_token" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_board_provider_region_board_token_unique" UNIQUE("provider","region","board_token")
);
--> statement-breakpoint
CREATE TABLE "employers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"website_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"board_id" uuid NOT NULL,
	"external_source" "provider" NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"seniority" "seniority" DEFAULT 'unknown'::"seniority" NOT NULL,
	"location_text" text,
	"location_scope" "location_scope" DEFAULT 'unknown'::"location_scope" NOT NULL,
	"location_places" text[] DEFAULT '{}'::text[] NOT NULL,
	"work_mode" "work_mode" DEFAULT 'unspecified'::"work_mode" NOT NULL,
	"salary_min" integer,
	"salary_max" integer,
	"salary_currency" char(3),
	"salary_period" "salary_period",
	"description" text,
	"apply_url" text NOT NULL,
	"posted_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"content_hash" text NOT NULL,
	"content_changed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "external_source_external_id_unique" UNIQUE("external_source","external_id"),
	CONSTRAINT "salary_min_positive" CHECK ("salary_min" IS NULL OR "salary_min" > 0),
	CONSTRAINT "salary_max_more_than_min" CHECK ("salary_min" <= "salary_max"),
	CONSTRAINT "salary_currency_if_salary_min_or_max" CHECK (("salary_min" IS NULL AND "salary_max" IS NULL) OR "salary_currency" IS NOT NULL),
	CONSTRAINT "salary_period_if_salary_min_or_max" CHECK (("salary_min" IS NULL AND "salary_max" IS NULL) OR "salary_period" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX "employer_board_employer_id_idx" ON "employer_boards" ("employer_id");--> statement-breakpoint
CREATE INDEX "jobs_open_board_id_idx" ON "jobs" ("board_id") WHERE ("closed_at" is null);--> statement-breakpoint
ALTER TABLE "employer_boards" ADD CONSTRAINT "employer_boards_employer_id_employers_id_fkey" FOREIGN KEY ("employer_id") REFERENCES "employers"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_board_id_employer_boards_id_fkey" FOREIGN KEY ("board_id") REFERENCES "employer_boards"("id") ON DELETE RESTRICT;