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
