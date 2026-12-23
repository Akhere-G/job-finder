variable "github_repository" {
  description = "GitHub repository allowed to assume the Terraform roles, as owner/name."
  type        = string
  default     = "Akhere-G/job-finder"
}

variable "region" {
  description = "AWS region that holds the state bucket."
  type        = string
  default     = "eu-west-2"
}

variable "environment" {
  description = "Environment name used in resource names and tags."
  type        = string
  default     = "production"
}

variable "state_bucket_name" {
  description = "Globally unique name of the S3 bucket that stores the Terraform state."
  type        = string
}
