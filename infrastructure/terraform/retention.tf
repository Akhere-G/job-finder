locals {
  retention_schedule_name     = "${local.name_prefix}-retention"
  retention_schedule          = "cron(30 3 * * ? *)"
  retention_schedule_timezone = "Europe/London"
  retention_retry_attempts    = 2
  retention_retry_max_age_s   = 3600
}

resource "aws_iam_role" "retention_scheduler" {
  name = "${local.retention_schedule_name}-scheduler-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Action    = ["sts:AssumeRole"]
        Principal = { Service = ["scheduler.amazonaws.com"] }
        Condition = {
          StringEquals = { "aws:SourceAccount" = local.account_id }
          ArnLike      = { "aws:SourceArn" = local.daily_workflow_schedule_group_arn }
        }
      },
    ]
  })
}

resource "aws_iam_role_policy" "retention_scheduler" {
  name = "${local.retention_schedule_name}-scheduler-policy"
  role = aws_iam_role.retention_scheduler.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["lambda:InvokeFunction"]
        Resource = [aws_lambda_function.worker["retention"].arn]
      },
    ]
  })
}

resource "aws_scheduler_schedule" "retention" {
  name                         = local.retention_schedule_name
  state                        = "ENABLED"
  schedule_expression          = local.retention_schedule
  schedule_expression_timezone = local.retention_schedule_timezone

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.worker["retention"].arn
    role_arn = aws_iam_role.retention_scheduler.arn

    retry_policy {
      maximum_retry_attempts       = local.retention_retry_attempts
      maximum_event_age_in_seconds = local.retention_retry_max_age_s
    }
  }

  depends_on = [aws_iam_role_policy.retention_scheduler]
}
