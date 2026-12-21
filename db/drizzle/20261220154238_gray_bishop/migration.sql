CREATE TABLE "user_activity_days" (
	"user_id" uuid,
	"day" date,
	CONSTRAINT "user_activity_days_pkey" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "user_activity_days" ADD CONSTRAINT "user_activity_days_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;