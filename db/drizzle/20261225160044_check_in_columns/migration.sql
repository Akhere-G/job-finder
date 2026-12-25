ALTER TABLE "applications" ADD COLUMN "last_check_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "check_in_due_at" timestamp with time zone;