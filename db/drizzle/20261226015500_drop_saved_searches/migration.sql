ALTER TABLE "saved_searches" DROP CONSTRAINT "saved_searches_latest_search_run_id_search_runs_id_fkey";--> statement-breakpoint
ALTER TABLE "job_matches" DROP CONSTRAINT "job_matches_search_run_id_search_runs_id_fkey";--> statement-breakpoint
ALTER TABLE "search_runs" DROP CONSTRAINT "search_runs_saved_search_id_saved_searches_id_fkey";--> statement-breakpoint
DROP TABLE "saved_searches";--> statement-breakpoint
DROP TABLE "job_matches";--> statement-breakpoint
DROP TABLE "search_runs";--> statement-breakpoint
DROP TYPE "saved_search_status";--> statement-breakpoint
DROP TYPE "search_run_status";--> statement-breakpoint
DROP TYPE "search_run_trigger";