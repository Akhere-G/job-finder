ALTER TABLE "jobs" ADD COLUMN "employment_type" "employment_type" DEFAULT 'unknown'::"employment_type" NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "desired_sectors" "employer_sector"[] DEFAULT '{}'::"employer_sector"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "unwanted_sectors" "employer_sector"[] DEFAULT '{}'::"employer_sector"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "company_values" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "company_sizes" "company_size_band"[] DEFAULT '{}'::"company_size_band"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "needs_visa_sponsorship" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "employment_types" "employment_type"[] DEFAULT '{}'::"employment_type"[] NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_desired_sectors_count" CHECK (cardinality("desired_sectors") <= 5);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_unwanted_sectors_count" CHECK (cardinality("unwanted_sectors") <= 5);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_sectors_disjoint" CHECK (NOT ("desired_sectors" && "unwanted_sectors"));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_company_values_allowed" CHECK (cardinality("company_values") <= 5 AND "company_values" <@ ARRAY['learning', 'work_life_balance', 'flexible_hours', 'diversity_inclusion', 'social_impact', 'sustainability', 'transparency', 'autonomy', 'collaboration', 'innovation']::text[]);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_company_sizes_known" CHECK (NOT ('unknown' = ANY("company_sizes")));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_employment_types_known" CHECK (NOT ('unknown' = ANY("employment_types")));