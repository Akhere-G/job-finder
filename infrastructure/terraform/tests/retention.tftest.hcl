mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "123456789012"
    }
  }

  mock_data "aws_region" {
    defaults = {
      name = "eu-west-2"
    }
  }

  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-mock-role"
    }
  }

  mock_resource "aws_cloudwatch_log_group" {
    defaults = {
      arn = "arn:aws:logs:eu-west-2:123456789012:log-group:/aws/mock"
    }
  }

  mock_resource "aws_lambda_function" {
    defaults = {
      arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-mock"
    }
  }

  mock_resource "aws_sns_topic" {
    defaults = {
      arn = "arn:aws:sns:eu-west-2:123456789012:buzzscout-production-alarms"
    }
  }

  mock_data "aws_partition" {
    defaults = {
      partition = "aws"
    }
  }
}

override_resource {
  target          = aws_sqs_queue.search_run_requests
  override_during = plan
  values = {
    arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-search-run-requests"
  }
}

override_resource {
  target          = aws_sqs_queue.search_run_requests_dead_letter
  override_during = plan
  values = {
    arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-search-run-requests-dlq"
  }
}

override_resource {
  target          = aws_sqs_queue.notifications
  override_during = plan
  values = {
    arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications"
  }
}

override_resource {
  target          = aws_sqs_queue.notifications_dead_letter
  override_during = plan
  values = {
    arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications-dlq"
  }
}

override_resource {
  target          = aws_lambda_function.worker["retention"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-retention"
  }
}

variables {
  budget_alert_emails        = ["alerts@example.com"]
  reserve_worker_concurrency = true
}

run "retention_runs_once_a_day_in_the_early_london_morning" {
  command = plan

  assert {
    condition = (
      aws_scheduler_schedule.retention.schedule_expression == "cron(30 3 * * ? *)" &&
      aws_scheduler_schedule.retention.schedule_expression_timezone == "Europe/London" &&
      aws_scheduler_schedule.retention.state == "ENABLED"
    )
    error_message = "Retention must run daily at 03:30 London time."
  }

  assert {
    condition     = aws_scheduler_schedule.retention.target[0].arn == aws_lambda_function.worker["retention"].arn
    error_message = "The schedule must invoke the retention function."
  }

  assert {
    condition     = aws_lambda_function.worker["retention"].reserved_concurrent_executions == 1
    error_message = "Retention must run one at a time."
  }
}

run "the_retention_scheduler_can_only_invoke_the_retention_function" {
  command = plan

  assert {
    condition = (
      length(jsondecode(aws_iam_role_policy.retention_scheduler.policy).Statement) == 1 &&
      flatten([jsondecode(aws_iam_role_policy.retention_scheduler.policy).Statement[0].Action]) == ["lambda:InvokeFunction"] &&
      flatten([jsondecode(aws_iam_role_policy.retention_scheduler.policy).Statement[0].Resource]) == [aws_lambda_function.worker["retention"].arn]
    )
    error_message = "The scheduler role may only invoke the retention function."
  }

  assert {
    condition = (
      flatten([jsondecode(aws_iam_role.retention_scheduler.assume_role_policy).Statement[0].Principal.Service]) == ["scheduler.amazonaws.com"] &&
      jsondecode(aws_iam_role.retention_scheduler.assume_role_policy).Statement[0].Condition.StringEquals["aws:SourceAccount"] == "123456789012"
    )
    error_message = "Only EventBridge Scheduler in this account may assume the retention scheduler role."
  }
}

run "a_failed_retention_run_alarms" {
  command = plan

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["retention-errors"].namespace == "AWS/Lambda" &&
      aws_cloudwatch_metric_alarm.pipeline["retention-errors"].metric_name == "Errors" &&
      aws_cloudwatch_metric_alarm.pipeline["retention-errors"].threshold == 1 &&
      aws_cloudwatch_metric_alarm.pipeline["retention-errors"].dimensions["FunctionName"] == "buzzscout-production-retention"
    )
    error_message = "One retention error must raise the alarm."
  }
}
