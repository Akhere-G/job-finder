CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "embedding_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "embedding" vector(1024);--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "embedded_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "embedding_model" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "embedded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "embedding_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "embedding" vector(1024);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "embedded_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "embedding_model" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "embedded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "embedding_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "embedding" vector(1024);--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "embedded_input_hash" char(64);--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "embedding_model" text;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD COLUMN "embedded_at" timestamp with time zone;--> statement-breakpoint
UPDATE "jobs" SET "embedding_input_hash" = encode(sha256(convert_to("title" || E'\n' || coalesce("location_text", '') || E'\n' || coalesce("description", ''), 'UTF8')), 'hex');--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "embedding_input_hash" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_embedding_all_or_none" CHECK (num_nonnulls("embedding", "embedded_input_hash", "embedding_model", "embedded_at") IN (0, 4));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_embedding_all_or_none" CHECK (num_nonnulls("embedding", "embedded_input_hash", "embedding_model", "embedded_at") IN (0, 4));--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_embedding_all_or_none" CHECK (num_nonnulls("embedding", "embedded_input_hash", "embedding_model", "embedded_at") IN (0, 4));