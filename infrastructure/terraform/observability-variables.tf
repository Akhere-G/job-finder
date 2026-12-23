variable "runbook_base_url" {
  description = "Address of the deployment plan (spec 08) that holds the operations and monitoring runbooks. Alarm descriptions link to its sections."
  type        = string
  default     = "https://github.com/Akhere-G/job-finder/blob/main/docs/implementation/08_Deployment_and_CICD_Plan.md"

  validation {
    condition     = startswith(var.runbook_base_url, "https://")
    error_message = "runbook_base_url must be an https address."
  }
}

variable "state_machine_arn" {
  description = "ARN of the daily workflow state machine. Leave empty to watch the state machine this configuration creates."
  type        = string
  default     = ""

  validation {
    condition     = var.state_machine_arn == "" || startswith(var.state_machine_arn, "arn:aws:states:")
    error_message = "state_machine_arn must be empty or a Step Functions ARN."
  }
}

variable "dead_letter_queue_names" {
  description = "Names of further dead-letter queues to chart and alarm on, beyond the search run requests queue."
  type        = list(string)
  default     = []
}

variable "workflow_log_group_name" {
  description = "Log group that receives the daily run summary. Leave empty to read the summarise-daily-run function's log group."
  type        = string
  default     = ""
}
