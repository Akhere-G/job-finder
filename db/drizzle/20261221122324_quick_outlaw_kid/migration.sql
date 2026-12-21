CREATE TYPE "saved_search_status" AS ENUM('active', 'paused', 'archived');--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY,
	"summary" text,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"years_experience" smallint,
	"version" integer DEFAULT 1 NOT NULL,
	"timezone" text DEFAULT 'Europe/London' NOT NULL,
	"onboarded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_summary_length" CHECK (char_length("summary") <= 1000),
	CONSTRAINT "profiles_skills_count" CHECK (cardinality("skills") <= 30),
	CONSTRAINT "profiles_years_experience_range" CHECK ("years_experience" BETWEEN 0 AND 50)
);
--> statement-breakpoint
CREATE TABLE "saved_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"criteria" jsonb NOT NULL,
	"criteria_hash" char(64) NOT NULL,
	"criteria_version" integer DEFAULT 1 NOT NULL,
	"status" "saved_search_status" DEFAULT 'active'::"saved_search_status" NOT NULL,
	"alerts_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_searches_name_length" CHECK (char_length("name") BETWEEN 1 AND 80),
	CONSTRAINT "saved_searches_criteria_version" CHECK ("criteria_version" >= 1)
);
--> statement-breakpoint
CREATE INDEX "saved_searches_user_id_status_idx" ON "saved_searches" ("user_id","status");--> statement-breakpoint
CREATE INDEX "saved_searches_active_idx" ON "saved_searches" ("status") WHERE "status" = 'active';--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;