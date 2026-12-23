locals {
  google_identity_provider     = "accounts.google.com"
  web_identity_audience        = "sts.amazonaws.com"
  web_dispatch_session_seconds = 3600
  creates_web_dispatch_role    = var.web_service_account_unique_id != ""
  web_dispatch_role_count      = local.creates_web_dispatch_role ? 1 : 0
}

resource "aws_iam_role" "web_dispatch" {
  count = local.web_dispatch_role_count

  name                 = "${local.name_prefix}-web-dispatch"
  max_session_duration = local.web_dispatch_session_seconds

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Principal = { Federated = local.google_identity_provider }
        Action    = "sts:AssumeRoleWithWebIdentity"
        Condition = {
          StringEquals = {
            "${local.google_identity_provider}:sub"  = var.web_service_account_unique_id
            "${local.google_identity_provider}:oaud" = local.web_identity_audience
          }
        }
      },
    ]
  })
}

resource "aws_iam_role_policy" "web_dispatch" {
  count = local.web_dispatch_role_count

  name = "${local.name_prefix}-web-dispatch"
  role = aws_iam_role.web_dispatch[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["sqs:SendMessage"]
        Resource = [aws_sqs_queue.search_run_requests.arn]
      },
    ]
  })
}

output "search_run_queue_url" {
  description = "Set as SEARCH_RUN_QUEUE_URL on the Cloud Run service."
  value       = aws_sqs_queue.search_run_requests.url
}

output "web_dispatch_role_arn" {
  description = "Set as SEARCH_RUN_DISPATCH_ROLE_ARN on the Cloud Run service. Null until web_service_account_unique_id is set."
  value       = local.creates_web_dispatch_role ? aws_iam_role.web_dispatch[0].arn : null
}
