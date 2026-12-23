variable "github_repository" {
  description = "GitHub repository allowed to assume the Terraform roles, as owner/name."
  type        = string
  default     = "Akhere-G/job-finder"
}

variable "github_subject_prefix" {
  description = "Start of the subject claim GitHub puts in OIDC tokens for this repository. This repository uses immutable subjects, so it holds the owner and repository IDs: repo:<owner>@<owner id>/<repo>@<repo id>. Read it from gh api repos/<owner>/<repo>/actions/oidc/customization/sub."
  type        = string
  default     = "repo:Akhere-G@43610712/job-finder@1467976951"

  validation {
    condition     = can(regex("^repo:[^/]+/[^:]+$", var.github_subject_prefix))
    error_message = "github_subject_prefix must look like repo:owner/name or repo:owner@id/name@id."
  }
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
