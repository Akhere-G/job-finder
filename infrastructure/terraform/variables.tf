variable "github_repository" {
  description = "GitHub repository that owns this infrastructure, as owner/name."
  type        = string
  default     = "Akhere-G/job-finder"
}

variable "environment" {
  description = "Environment name used in resource names and tags."
  type        = string
  default     = "production"
}

variable "region" {
  description = "AWS region for the application resources."
  type        = string
  default     = "eu-west-2"
}

variable "budget_alert_emails" {
  description = "Addresses that receive the monthly budget alerts."
  type        = list(string)
  sensitive   = true

  validation {
    condition = length(var.budget_alert_emails) > 0 && alltrue([
      for address in var.budget_alert_emails : can(regex("^[^@[:space:]]+@[^@[:space:]]+$", address))
    ])
    error_message = "Provide at least one address, and make every address look like name@domain."
  }
}

variable "budget_warning_usd" {
  description = "Actual monthly spend in USD that sends the warning alert. A fixed FX stand-in for 10 GBP."
  type        = number
  default     = 13
}

variable "budget_critical_usd" {
  description = "Actual monthly spend in USD that sends the critical alert. A fixed FX stand-in for 15 GBP."
  type        = number
  default     = 19
}

variable "budget_limit_usd" {
  description = "Monthly budget limit in USD."
  type        = number
  default     = 25

  validation {
    condition     = var.budget_warning_usd < var.budget_critical_usd && var.budget_critical_usd <= var.budget_limit_usd
    error_message = "Thresholds must satisfy warning < critical <= limit."
  }
}
