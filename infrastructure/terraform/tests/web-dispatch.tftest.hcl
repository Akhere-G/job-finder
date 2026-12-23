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

run "only_the_web_service_account_can_assume_the_dispatch_role" {
  command = plan

  assert {
    condition     = aws_iam_role.web_dispatch[0].name == "buzzscout-production-web-dispatch"
    error_message = "The role must be named <name_prefix>-web-dispatch."
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.web_dispatch[0].assume_role_policy).Statement[0].Principal.Federated == "accounts.google.com" &&
      jsondecode(aws_iam_role.web_dispatch[0].assume_role_policy).Statement[0].Action == "sts:AssumeRoleWithWebIdentity"
    )
    error_message = "The role must trust Google identity tokens through web identity federation."
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.web_dispatch[0].assume_role_policy).Statement[0].Condition.StringEquals["accounts.google.com:sub"] == var.web_service_account_unique_id &&
      jsondecode(aws_iam_role.web_dispatch[0].assume_role_policy).Statement[0].Condition.StringEquals["accounts.google.com:oaud"] == "sts.amazonaws.com"
    )
    error_message = "Only tokens for the Cloud Run service account and the STS audience may assume the role."
  }

  assert {
    condition     = aws_iam_role.web_dispatch[0].max_session_duration == 3600
    error_message = "Sessions must last at most an hour."
  }
}

run "the_dispatch_role_can_only_send_to_the_search_run_requests_queue" {
  command = plan

  assert {
    condition = (
      length(jsondecode(aws_iam_role_policy.web_dispatch[0].policy).Statement) == 1 &&
      jsondecode(aws_iam_role_policy.web_dispatch[0].policy).Statement[0].Action == ["sqs:SendMessage"] &&
      jsondecode(aws_iam_role_policy.web_dispatch[0].policy).Statement[0].Resource == ["arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-search-run-requests"]
    )
    error_message = "The web role may only send messages to the search run requests queue."
  }
}

run "without_a_service_account_there_is_no_dispatch_role" {
  command = plan

  variables {
    web_service_account_unique_id = ""
  }

  assert {
    condition     = length(aws_iam_role.web_dispatch) == 0 && length(aws_iam_role_policy.web_dispatch) == 0
    error_message = "No service account must mean no dispatch role."
  }
}

run "the_service_account_id_must_be_numeric" {
  command = plan

  variables {
    web_service_account_unique_id = "buzzscout-web@project.iam.gserviceaccount.com"
  }

  expect_failures = [var.web_service_account_unique_id]
}
