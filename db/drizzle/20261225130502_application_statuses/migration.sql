DROP INDEX "applications_user_id_status_idx";--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "review_state" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "review_state" DROP DEFAULT;--> statement-breakpoint
UPDATE "applications" SET
  "status" = CASE "status"
    WHEN 'not_applied' THEN CASE WHEN "review_state" = 'saved' THEN 'saved' END
    WHEN 'user_withdrew' THEN 'withdrew'
    WHEN 'company_rejected' THEN 'rejected'
    ELSE "status"
  END,
  "review_state" = CASE WHEN "review_state" = 'saved' THEN 'opened' ELSE "review_state" END;--> statement-breakpoint
DROP TYPE "application_status";--> statement-breakpoint
CREATE TYPE "application_status" AS ENUM('saved', 'applied', 'interviewing', 'withdrew', 'rejected', 'hired');--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "status" SET DATA TYPE "application_status" USING "status"::"application_status";--> statement-breakpoint
DROP TYPE "review_state";--> statement-breakpoint
CREATE TYPE "review_state" AS ENUM('opened', 'dismissed');--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "review_state" SET DATA TYPE "review_state" USING "review_state"::"review_state";--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "review_state" SET DEFAULT 'opened'::"review_state";--> statement-breakpoint
CREATE INDEX "applications_user_id_status_idx" ON "applications" ("user_id","status") WHERE ("status" is not null);
