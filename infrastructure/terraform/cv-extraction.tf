locals {
  cv_model_id                        = "anthropic.claude-haiku-5-5"
  cv_model_region                    = "eu-west-2"
  cv_extraction_session_seconds      = 3600
  cv_extraction_alarm_period_seconds = 300
  cv_extraction_token_period_seconds = 3600
  cv_extraction_client_error_limit   = 5
  cv_extraction_hourly_token_limit   = 1000000
}

resource "aws_iam_role" "cv_extraction" {
  count = local.web_dispatch_role_count

  name                 = "${local.name_prefix}-web-cv-extraction"
  max_session_duration = local.cv_extraction_session_seconds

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

resource "aws_iam_role_policy" "cv_extraction" {
  count = local.web_dispatch_role_count

  name = "${local.name_prefix}-web-cv-extraction"
  role = aws_iam_role.cv_extraction[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["bedrock:InvokeModel"]
        Resource = ["arn:aws:bedrock:${local.cv_model_region}::foundation-model/${local.cv_model_id}"]
      },
    ]
  })
}

resource "aws_cloudwatch_metric_alarm" "cv_extraction_client_errors" {
  alarm_name          = "${local.name_prefix}-cv-extraction-client-errors"
  alarm_description   = "Runbook: ${var.runbook_base_url}#cv-extraction. The CV model is refusing requests."
  namespace           = "AWS/Bedrock"
  metric_name         = "InvocationClientErrors"
  statistic           = "Sum"
  comparison_operator = "GreaterThanThreshold"
  threshold           = local.cv_extraction_client_error_limit
  dimensions          = { ModelId = local.cv_model_id }
  period              = local.cv_extraction_alarm_period_seconds
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
}

resource "aws_cloudwatch_metric_alarm" "cv_extraction_input_tokens" {
  alarm_name          = "${local.name_prefix}-cv-extraction-input-tokens"
  alarm_description   = "Runbook: ${var.runbook_base_url}#cv-extraction. CV model token use is above the hourly budget."
  namespace           = "AWS/Bedrock"
  metric_name         = "InputTokenCount"
  statistic           = "Sum"
  comparison_operator = "GreaterThanThreshold"
  threshold           = local.cv_extraction_hourly_token_limit
  dimensions          = { ModelId = local.cv_model_id }
  period              = local.cv_extraction_token_period_seconds
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
}

output "cv_extraction_role_arn" {
  description = "Set as CV_BEDROCK_ROLE_ARN on the Cloud Run service. Null until web_service_account_unique_id is set."
  value       = local.creates_web_dispatch_role ? aws_iam_role.cv_extraction[0].arn : null
}
