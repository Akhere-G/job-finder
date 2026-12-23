variable "worker_packages" {
  description = "Zip file and base64 SHA-256 hash for each worker, keyed by worker name. A worker that is missing falls back to dist/workers/<worker>.zip."
  type = map(object({
    filename         = string
    source_code_hash = string
  }))
  default = {}
}

variable "matching_queue_arn" {
  description = "ARN of the SQS queue that triggers the matching worker. Leave empty until the queue exists."
  type        = string
  default     = ""

  validation {
    condition     = var.matching_queue_arn == "" || can(regex("^arn:aws:sqs:[a-z0-9-]+:[0-9]{12}:[A-Za-z0-9_-]+$", var.matching_queue_arn))
    error_message = "matching_queue_arn must be empty or an SQS queue ARN."
  }
}
