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

variables {
  budget_alert_emails = ["alerts@example.com"]
}

run "search_run_requests_are_encrypted_and_dead_letter_after_five_receives" {
  command = plan

  assert {
    condition = (
      aws_sqs_queue.search_run_requests.name == "buzzscout-production-search-run-requests" &&
      aws_sqs_queue.search_run_requests_dead_letter.name == "buzzscout-production-search-run-requests-dlq"
    )
    error_message = "The queue and its dead-letter queue must be named after the environment."
  }

  assert {
    condition = (
      aws_sqs_queue.search_run_requests.sqs_managed_sse_enabled &&
      aws_sqs_queue.search_run_requests_dead_letter.sqs_managed_sse_enabled
    )
    error_message = "Both queues must be encrypted at rest."
  }

  assert {
    condition = (
      jsondecode(aws_sqs_queue.search_run_requests.redrive_policy).maxReceiveCount == 5 &&
      jsondecode(aws_sqs_queue.search_run_requests.redrive_policy).deadLetterTargetArn == aws_sqs_queue.search_run_requests_dead_letter.arn
    )
    error_message = "A message must move to the dead-letter queue after 5 receives."
  }

  assert {
    condition     = aws_sqs_queue.search_run_requests.visibility_timeout_seconds >= 6 * aws_lambda_function.worker["matching"].timeout
    error_message = "The visibility timeout must be at least six times the matching timeout, as AWS advises for Lambda triggers."
  }

  assert {
    condition     = aws_sqs_queue.search_run_requests_dead_letter.message_retention_seconds == 1209600
    error_message = "Dead letters must be kept for the 14-day maximum."
  }
}

run "the_dead_letter_queue_raises_an_alarm" {
  command = plan

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-search-run-requests-dlq"].metric_name == "ApproximateNumberOfMessagesVisible" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-search-run-requests-dlq"].dimensions["QueueName"] == "buzzscout-production-search-run-requests-dlq" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-search-run-requests-dlq"].threshold == 0
    )
    error_message = "The search run requests dead-letter queue must alarm as soon as it is not empty."
  }
}

run "digest_requests_have_their_own_encrypted_queue_that_dead_letters_after_five_receives" {
  command = plan

  assert {
    condition = (
      aws_sqs_queue.notifications.name == "buzzscout-production-notifications" &&
      aws_sqs_queue.notifications_dead_letter.name == "buzzscout-production-notifications-dlq" &&
      aws_sqs_queue.notifications.sqs_managed_sse_enabled &&
      aws_sqs_queue.notifications_dead_letter.sqs_managed_sse_enabled
    )
    error_message = "The notifications queue and its dead-letter queue must be named after the environment and encrypted."
  }

  assert {
    condition = (
      jsondecode(aws_sqs_queue.notifications.redrive_policy).maxReceiveCount == 5 &&
      jsondecode(aws_sqs_queue.notifications.redrive_policy).deadLetterTargetArn == aws_sqs_queue.notifications_dead_letter.arn &&
      aws_sqs_queue.notifications_dead_letter.message_retention_seconds == 1209600
    )
    error_message = "A digest request must move to the dead-letter queue after 5 receives and be kept for 14 days there."
  }

  assert {
    condition     = aws_sqs_queue.notifications.visibility_timeout_seconds >= 6 * aws_lambda_function.worker["notification"].timeout
    error_message = "The visibility timeout must be at least six times the notification worker's timeout."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-notifications-dlq"].metric_name == "ApproximateNumberOfMessagesVisible" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-notifications-dlq"].threshold == 0
    )
    error_message = "The notifications dead-letter queue must alarm as soon as it is not empty."
  }
}

run "the_notifications_queue_triggers_the_notification_worker" {
  command = plan

  assert {
    condition = (
      aws_lambda_event_source_mapping.notification.event_source_arn == aws_sqs_queue.notifications.arn &&
      toset(aws_lambda_event_source_mapping.notification.function_response_types) == toset(["ReportBatchItemFailures"]) &&
      aws_lambda_event_source_mapping.notification.batch_size <= 10
    )
    error_message = "The notifications queue must feed the notification worker in small batches with partial failures."
  }

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.worker["notification"].policy).Statement :
        statement.Resource if anytrue([for action in statement.Action : startswith(action, "sqs:")])
      ])) == toset([aws_sqs_queue.notifications.arn])
    )
    error_message = "The notification worker may only read the notifications queue."
  }
}
