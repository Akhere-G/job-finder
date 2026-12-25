variable "worker_packages" {
  description = "Zip file and base64 SHA-256 hash for each worker, keyed by worker name. A worker that is missing falls back to dist/workers/<worker>.zip."
  type = map(object({
    filename         = string
    source_code_hash = string
  }))
  default = {}
}

variable "reserve_worker_concurrency" {
  description = "Reserve Lambda concurrency for each worker. Keep false while the account's concurrent executions quota is the default of 10, because AWS refuses reservations that leave fewer than 10 unreserved. Set true once the quota is raised."
  type        = bool
  default     = false
}

variable "web_service_account_unique_id" {
  description = "Numeric unique ID of the Cloud Run service account that sends search run requests (gcloud iam service-accounts describe … --format='value(uniqueId)'). Empty creates no dispatch role."
  type        = string
  default     = ""

  validation {
    condition     = can(regex("^([0-9]{21})?$", var.web_service_account_unique_id))
    error_message = "web_service_account_unique_id must be the service account's 21-digit unique ID, or empty."
  }
}

variable "matching_scoring_method" {
  description = "How search runs rank jobs: hybrid (rules blended with embedding similarity) or rules (rules only, no Bedrock call per run). Job embeddings are made either way, so switching back to hybrid needs no backfill."
  type        = string
  default     = "hybrid"

  validation {
    condition     = contains(["hybrid", "rules"], var.matching_scoring_method)
    error_message = "matching_scoring_method must be hybrid or rules."
  }
}

variable "job_insights_model" {
  description = "How the daily workflow extracts job insights: nova-micro (Amazon Nova Micro, capped at 1,000 jobs a day, falling back to the rules insights on any failure) or rules (rules only, no Bedrock call)."
  type        = string
  default     = "nova-micro"

  validation {
    condition     = contains(["nova-micro", "rules"], var.job_insights_model)
    error_message = "job_insights_model must be nova-micro or rules."
  }
}
