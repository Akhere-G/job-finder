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

variables {
  budget_alert_emails           = ["alerts@example.com"]
  web_service_account_unique_id = "112233445566778899001"
}

run "only_the_web_service_account_can_assume_the_cv_extraction_role" {
  command = plan

  assert {
    condition     = aws_iam_role.cv_extraction[0].name == "buzzscout-production-web-cv-extraction"
    error_message = "The role must be named <name_prefix>-web-cv-extraction."
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.cv_extraction[0].assume_role_policy).Statement[0].Principal.Federated == "accounts.google.com" &&
      jsondecode(aws_iam_role.cv_extraction[0].assume_role_policy).Statement[0].Action == "sts:AssumeRoleWithWebIdentity" &&
      jsondecode(aws_iam_role.cv_extraction[0].assume_role_policy).Statement[0].Condition.StringEquals["accounts.google.com:sub"] == var.web_service_account_unique_id &&
      jsondecode(aws_iam_role.cv_extraction[0].assume_role_policy).Statement[0].Condition.StringEquals["accounts.google.com:oaud"] == "sts.amazonaws.com"
    )
    error_message = "Only Google tokens for the Cloud Run service account and the STS audience may assume the role."
  }

  assert {
    condition     = aws_iam_role.cv_extraction[0].max_session_duration == 3600
    error_message = "Sessions must last at most an hour."
  }
}

run "the_cv_extraction_role_can_only_invoke_the_one_in_region_model" {
  command = plan

  assert {
    condition = (
      length(jsondecode(aws_iam_role_policy.cv_extraction[0].policy).Statement) == 1 &&
      jsondecode(aws_iam_role_policy.cv_extraction[0].policy).Statement[0].Action == ["bedrock:InvokeModel"] &&
      jsondecode(aws_iam_role_policy.cv_extraction[0].policy).Statement[0].Resource == ["arn:aws:bedrock:eu-west-2::foundation-model/anthropic.claude-haiku-5-5"]
    )
    error_message = "The role may only invoke the CV model in eu-west-2."
  }
}

run "cv_extraction_errors_and_token_use_raise_alarms" {
  command = plan

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.cv_extraction_client_errors.namespace == "AWS/Bedrock" &&
      aws_cloudwatch_metric_alarm.cv_extraction_client_errors.metric_name == "InvocationClientErrors" &&
      aws_cloudwatch_metric_alarm.cv_extraction_client_errors.dimensions.ModelId == "anthropic.claude-haiku-5-5"
    )
    error_message = "Client errors on the CV model must raise an alarm."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.cv_extraction_input_tokens.metric_name == "InputTokenCount" &&
      aws_cloudwatch_metric_alarm.cv_extraction_input_tokens.period == 3600
    )
    error_message = "Hourly input tokens on the CV model must raise an alarm."
  }
}

run "without_a_service_account_there_is_no_cv_extraction_role" {
  command = plan

  variables {
    web_service_account_unique_id = ""
  }

  assert {
    condition     = length(aws_iam_role.cv_extraction) == 0 && length(aws_iam_role_policy.cv_extraction) == 0
    error_message = "No service account must mean no CV extraction role."
  }
}
