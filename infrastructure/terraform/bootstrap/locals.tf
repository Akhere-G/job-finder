locals {
  name_prefix = "buzzscout-${var.environment}"

  common_tags = {
    Project     = "buzzscout"
    Environment = var.environment
    ManagedBy   = "terraform"
    Repository  = var.github_repository
  }

  github_oidc_host = "token.actions.githubusercontent.com"
  sts_audience     = "sts.amazonaws.com"
  state_lock_files = "${aws_s3_bucket.state.arn}/*.tflock"
}
