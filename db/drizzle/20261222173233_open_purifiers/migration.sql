CREATE TYPE "application_status" AS ENUM('not_applied', 'applied', 'user_withdrew', 'company_rejected');--> statement-breakpoint
CREATE TYPE "review_state" AS ENUM('opened', 'saved', 'dismissed');--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"status" "application_status" DEFAULT 'not_applied'::"application_status" NOT NULL,
	"review_state" "review_state" DEFAULT 'opened'::"review_state" NOT NULL,
	"applied_at" timestamp with time zone,
	"status_changed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_user_id_job_id_unique" UNIQUE("user_id","job_id")
);
--> statement-breakpoint
CREATE INDEX "applications_user_id_status_idx" ON "applications" ("user_id","status");--> statement-breakpoint
CREATE INDEX "applications_user_id_review_state_updated_at_idx" ON "applications" ("user_id","review_state","updated_at" desc);--> statement-breakpoint
CREATE INDEX "applications_job_id_idx" ON "applications" ("job_id");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_jobs_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT;