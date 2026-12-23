locals {
  name_prefix = "buzzscout-${var.environment}"

  common_tags = {
    Project     = "buzzscout"
    Environment = var.environment
    ManagedBy   = "terraform"
    Repository  = var.github_repository
  }

  budget_alert_thresholds = {
    warning  = var.budget_warning_usd
    critical = var.budget_critical_usd
  }
}
