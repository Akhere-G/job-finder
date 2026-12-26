ALTER TABLE "job_insights" ADD COLUMN "responsibilities" text[];--> statement-breakpoint
ALTER TABLE "job_insights" ADD COLUMN "benefits" text[];--> statement-breakpoint
ALTER TABLE "job_insights" ADD COLUMN "application_process" text[];--> statement-breakpoint
ALTER TABLE "job_insights" ADD COLUMN "company_values" text[];--> statement-breakpoint
ALTER TABLE "job_insights" ADD COLUMN "sections_version" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "job_insights" ADD CONSTRAINT "job_insights_responsibilities_count" CHECK (cardinality("responsibilities") <= 8);--> statement-breakpoint
ALTER TABLE "job_insights" ADD CONSTRAINT "job_insights_benefits_count" CHECK (cardinality("benefits") <= 8);--> statement-breakpoint
ALTER TABLE "job_insights" ADD CONSTRAINT "job_insights_application_process_count" CHECK (cardinality("application_process") <= 8);--> statement-breakpoint
ALTER TABLE "job_insights" ADD CONSTRAINT "job_insights_company_values_count" CHECK (cardinality("company_values") <= 8);