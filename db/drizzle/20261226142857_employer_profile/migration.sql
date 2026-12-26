ALTER TYPE "company_size_band" RENAME VALUE 'micro' TO 'startup';--> statement-breakpoint
ALTER TYPE "company_size_band" RENAME VALUE 'small' TO 'scaleup';--> statement-breakpoint
ALTER TYPE "company_size_band" RENAME VALUE 'medium' TO 'midsize';--> statement-breakpoint
ALTER TYPE "company_size_band" RENAME VALUE 'large' TO 'enterprise';--> statement-breakpoint
CREATE TYPE "employer_sector" AS ENUM('fintech', 'insurtech', 'trading_investment', 'healthtech', 'legaltech', 'ecommerce_retail', 'marketplaces', 'travel_mobility', 'media_gaming', 'enterprise_software', 'developer_tools', 'cybersecurity', 'ai_data', 'climate_energy', 'edtech', 'hardware_robotics', 'consultancy', 'other');--> statement-breakpoint
ALTER TABLE "employers" ADD COLUMN "sector" "employer_sector";--> statement-breakpoint
ALTER TABLE "employers" ADD COLUMN "size_band" "company_size_band" DEFAULT 'unknown'::"company_size_band" NOT NULL;--> statement-breakpoint
ALTER TABLE "employers" ADD COLUMN "visa_sponsor_listed" boolean;--> statement-breakpoint
ALTER TABLE "employers" ADD COLUMN "visa_sponsor_checked_on" date;--> statement-breakpoint
ALTER TABLE "employers" ADD CONSTRAINT "employers_visa_sponsor_check_complete" CHECK (("visa_sponsor_listed" IS NULL) = ("visa_sponsor_checked_on" IS NULL));