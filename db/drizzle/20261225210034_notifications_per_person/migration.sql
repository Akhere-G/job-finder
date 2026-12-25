DELETE FROM "notifications";--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_saved_search_id_saved_searches_id_fkey";--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_search_run_id_search_runs_id_fkey";--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_saved_search_id_digest_date_unique";--> statement-breakpoint
DROP INDEX "notifications_user_id_idx";--> statement-breakpoint
DROP INDEX "notifications_search_run_id_idx";--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "match_run_id" uuid;--> statement-breakpoint
ALTER TABLE "notifications" DROP COLUMN "saved_search_id";--> statement-breakpoint
ALTER TABLE "notifications" DROP COLUMN "search_run_id";--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_digest_date_unique" UNIQUE("user_id","digest_date");--> statement-breakpoint
CREATE INDEX "notifications_match_run_id_idx" ON "notifications" ("match_run_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_match_run_id_match_runs_id_fkey" FOREIGN KEY ("match_run_id") REFERENCES "match_runs"("id") ON DELETE SET NULL;