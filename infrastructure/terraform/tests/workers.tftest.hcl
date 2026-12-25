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

variables {
  budget_alert_emails = ["alerts@example.com"]

  reserve_worker_concurrency = true

  worker_packages = {
    ingestion = {
      filename         = "dist/workers/ingestion.zip"
      source_code_hash = "aW5nZXN0aW9uLWhhc2g="
    }
    embedding = {
      filename         = "dist/workers/embedding.zip"
      source_code_hash = "ZW1iZWRkaW5nLWhhc2g="
    }
    matching = {
      filename         = "dist/workers/matching.zip"
      source_code_hash = "bWF0Y2hpbmctaGFzaA=="
    }
    notification = {
      filename         = "dist/workers/notification.zip"
      source_code_hash = "bm90aWZpY2F0aW9uLWhhc2g="
    }
    retention = {
      filename         = "dist/workers/retention.zip"
      source_code_hash = "cmV0ZW50aW9uLWhhc2g="
    }
  }
}

run "there_is_one_function_per_worker_on_nodejs24_arm64" {
  command = plan

  assert {
    condition     = toset(keys(aws_lambda_function.worker)) == toset(["ingestion", "embedding", "matching", "notification", "retention"])
    error_message = "There must be exactly the ingestion, embedding, matching, notification and retention functions."
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.function_name == "buzzscout-production-${worker}"
    ])
    error_message = "Function names must be <name_prefix>-<worker>."
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.runtime == "nodejs24.x" && toset(fn.architectures) == toset(["arm64"]) && fn.handler == "index.handler"
    ])
    error_message = "Every worker must run nodejs24.x on arm64 with the index.handler entry point."
  }
}

run "timeouts_memory_and_concurrency_are_bounded" {
  command = plan

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.timeout >= 30 && fn.timeout <= 900 && fn.memory_size >= 256 && fn.memory_size <= 2048
    ])
    error_message = "Timeouts must be 30 to 900 seconds and memory 256 to 2048 MB."
  }

  assert {
    condition     = aws_lambda_function.worker["ingestion"].timeout >= 300 && aws_lambda_function.worker["embedding"].timeout >= 300
    error_message = "Ingestion and embedding must allow at least five minutes."
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.reserved_concurrent_executions != null
    ])
    error_message = "Every worker must have reserved concurrency."
  }

  assert {
    condition     = aws_lambda_function.worker["ingestion"].reserved_concurrent_executions == 1 && aws_lambda_function.worker["embedding"].reserved_concurrent_executions == 1
    error_message = "Ingestion and embedding must each run one at a time."
  }

  assert {
    condition     = aws_lambda_function.worker["matching"].reserved_concurrent_executions >= 5
    error_message = "The SQS-triggered matching worker needs at least five reserved executions so the queue poller is not throttled."
  }

  assert {
    condition     = sum([for worker, fn in aws_lambda_function.worker : fn.reserved_concurrent_executions]) <= 10
    error_message = "Total reserved concurrency must stay at 10 or below to bound database connections."
  }
}

run "function_environment_holds_only_non_secret_settings" {
  command = plan

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      alltrue([for key, value in fn.environment[0].variables : contains(["SSM_PARAMETER_PREFIX", "NODE_OPTIONS", "MATCHING_SCORING_METHOD"], key)])
    ])
    error_message = "Only SSM_PARAMETER_PREFIX, NODE_OPTIONS and MATCHING_SCORING_METHOD may be set as environment variables."
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.environment[0].variables["SSM_PARAMETER_PREFIX"] == "/buzzscout/production/${worker}"
    ])
    error_message = "Each worker's SSM_PARAMETER_PREFIX must be its own parameter path."
  }

  assert {
    condition = alltrue(flatten([
      for worker, fn in aws_lambda_function.worker : [
        for key, value in fn.environment[0].variables :
        !can(regex("(?i)secret|token|password|database_url|api_key|postgres", "${key}=${value}"))
      ]
    ]))
    error_message = "No environment variable name or value may look like a secret."
  }
}

run "package_comes_from_the_worker_packages_variable" {
  command = plan

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.filename == var.worker_packages[worker].filename && fn.source_code_hash == var.worker_packages[worker].source_code_hash
    ])
    error_message = "Each function must deploy the filename and hash given for it in worker_packages."
  }
}

run "package_paths_default_to_the_build_output_when_no_packages_are_given" {
  command = plan

  variables {
    worker_packages = {}
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      endswith(fn.filename, "dist/workers/${worker}.zip")
    ])
    error_message = "Without worker_packages each function must default to dist/workers/<worker>.zip."
  }
}

run "roles_can_only_be_assumed_by_lambda" {
  command = plan

  assert {
    condition     = toset(keys(aws_iam_role.worker)) == toset(["ingestion", "embedding", "matching", "notification", "retention"])
    error_message = "Each worker must have its own role."
  }

  assert {
    condition = alltrue([
      for worker, role in aws_iam_role.worker :
      length(jsondecode(role.assume_role_policy).Statement) == 1
    ])
    error_message = "Each assume-role policy must have exactly one statement."
  }

  assert {
    condition = alltrue([
      for worker, role in aws_iam_role.worker : (
        jsondecode(role.assume_role_policy).Statement[0].Effect == "Allow" &&
        flatten([jsondecode(role.assume_role_policy).Statement[0].Action]) == ["sts:AssumeRole"] &&
        flatten([jsondecode(role.assume_role_policy).Statement[0].Principal.Service]) == ["lambda.amazonaws.com"]
      )
    ])
    error_message = "Only lambda.amazonaws.com may assume a worker role."
  }

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker :
      policy.role == aws_iam_role.worker[worker].name
    ])
    error_message = "Each inline policy must be attached to its own worker's role."
  }
}

run "no_permission_uses_a_wildcard_action_or_resource" {
  command = plan

  assert {
    condition = alltrue(flatten([
      for worker, policy in aws_iam_role_policy.worker : [
        for statement in jsondecode(policy.policy).Statement : (
          statement.Effect == "Allow" &&
          alltrue([for action in statement.Action : !strcontains(action, "*")]) &&
          alltrue([for resource in statement.Resource : resource != "*" && startswith(resource, "arn:aws:")])
        )
      ]
    ]))
    error_message = "Every statement must allow named actions on named ARNs, never * or an action wildcard."
  }

  assert {
    condition = alltrue(flatten([
      for worker, policy in aws_iam_role_policy.worker : [
        for statement in jsondecode(policy.policy).Statement : [
          for action in statement.Action :
          contains(["ssm", "logs", "bedrock", "sqs"], split(":", action)[0])
        ]
      ]
    ]))
    error_message = "Workers may only use SSM, CloudWatch Logs, Bedrock and SQS permissions."
  }
}

run "each_worker_reads_only_its_own_ssm_parameters" {
  command = plan

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker :
      toset(flatten([
        for statement in jsondecode(policy.policy).Statement :
        statement.Resource if anytrue([for action in statement.Action : startswith(action, "ssm:")])
      ])) == toset(["arn:aws:ssm:eu-west-2:123456789012:parameter/buzzscout/production/${worker}/*"])
    ])
    error_message = "SSM permissions must cover only arn:aws:ssm:<region>:<account>:parameter/buzzscout/<environment>/<worker>/*."
  }

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker : (
        contains(flatten([
          for statement in jsondecode(policy.policy).Statement :
          statement.Action if anytrue([for action in statement.Action : startswith(action, "ssm:")])
        ]), "ssm:GetParameters") &&
        alltrue([
          for action in flatten([
            for statement in jsondecode(policy.policy).Statement :
            statement.Action if anytrue([for action in statement.Action : startswith(action, "ssm:")])
          ]) : contains(["ssm:GetParameters", "ssm:GetParameter"], action)
        ])
      )
    ])
    error_message = "SSM permissions must be GetParameters (and optionally GetParameter) only."
  }
}

run "each_worker_writes_only_its_own_log_group" {
  command = plan

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker :
      toset(flatten([
        for statement in jsondecode(policy.policy).Statement :
        statement.Resource if anytrue([for action in statement.Action : startswith(action, "logs:")])
      ])) == toset(["arn:aws:logs:eu-west-2:123456789012:log-group:/aws/lambda/buzzscout-production-${worker}:*"])
    ])
    error_message = "Log permissions must cover only the worker's own log group."
  }

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker :
      toset(flatten([
        for statement in jsondecode(policy.policy).Statement :
        statement.Action if anytrue([for action in statement.Action : startswith(action, "logs:")])
      ])) == toset(["logs:CreateLogStream", "logs:PutLogEvents"])
    ])
    error_message = "Log permissions must be CreateLogStream and PutLogEvents only."
  }
}

run "log_groups_are_per_function_with_fourteen_day_retention" {
  command = plan

  assert {
    condition     = toset(keys(aws_cloudwatch_log_group.worker)) == toset(["ingestion", "embedding", "matching", "notification", "retention"])
    error_message = "Each worker must have its own log group."
  }

  assert {
    condition = alltrue([
      for worker, group in aws_cloudwatch_log_group.worker :
      group.name == "/aws/lambda/buzzscout-production-${worker}" && group.retention_in_days == 14
    ])
    error_message = "Log groups must be /aws/lambda/<function name> with 14 days of retention."
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.logging_config[0].log_group == aws_cloudwatch_log_group.worker[worker].name
    ])
    error_message = "Each function must log to its own group."
  }
}

run "only_the_embedding_and_matching_workers_may_invoke_the_titan_model" {
  command = plan

  assert {
    condition = toset([
      for worker, policy in aws_iam_role_policy.worker : worker
      if anytrue(flatten([
        for statement in jsondecode(policy.policy).Statement :
        [for action in statement.Action : startswith(action, "bedrock:")]
      ]))
    ]) == toset(["embedding", "matching"])
    error_message = "Only the embedding and matching roles may use Bedrock; ingestion and notification have no model access."
  }

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker : (
        contains(["ingestion", "notification", "retention"], worker) ? (
          length(flatten([
            for statement in jsondecode(policy.policy).Statement :
            statement.Resource if anytrue([for action in statement.Action : startswith(action, "bedrock:")])
          ])) == 0
          ) : (
          toset(flatten([
            for statement in jsondecode(policy.policy).Statement :
            statement.Resource if anytrue([for action in statement.Action : startswith(action, "bedrock:")])
          ])) == toset(["arn:aws:bedrock:eu-west-2::foundation-model/amazon.titan-embed-text-v2:0"]) &&
          toset(flatten([
            for statement in jsondecode(policy.policy).Statement :
            statement.Action if anytrue([for action in statement.Action : startswith(action, "bedrock:")])
          ])) == toset(["bedrock:InvokeModel"])
        )
      )
    ])
    error_message = "Bedrock access must be InvokeModel on the Titan Text Embeddings V2 model in eu-west-2 only."
  }
}

run "only_the_queue_consumers_read_queues" {
  command = plan

  assert {
    condition = toset([
      for worker, policy in aws_iam_role_policy.worker : worker
      if anytrue(flatten([
        for statement in jsondecode(policy.policy).Statement :
        [for action in statement.Action : startswith(action, "sqs:")]
      ]))
    ]) == toset(["matching", "notification"])
    error_message = "Only the matching and notification roles may have SQS permissions."
  }

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.worker["matching"].policy).Statement :
        statement.Action if anytrue([for action in statement.Action : startswith(action, "sqs:")])
      ])) == toset(["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]) &&
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.worker["matching"].policy).Statement :
        statement.Resource if anytrue([for action in statement.Action : startswith(action, "sqs:")])
      ])) == toset([aws_sqs_queue.search_run_requests.arn])
    )
    error_message = "The matching role must receive, delete and read attributes on exactly the search run requests queue."
  }
}

run "the_queue_triggers_matching_with_partial_batch_failures_and_bounded_fan_out" {
  command = plan

  assert {
    condition     = aws_lambda_event_source_mapping.matching.event_source_arn == aws_sqs_queue.search_run_requests.arn
    error_message = "The mapping must read the search run requests queue."
  }

  assert {
    condition     = toset(aws_lambda_event_source_mapping.matching.function_response_types) == toset(["ReportBatchItemFailures"])
    error_message = "The mapping must report batch item failures."
  }

  assert {
    condition     = aws_lambda_event_source_mapping.matching.batch_size >= 1 && aws_lambda_event_source_mapping.matching.batch_size <= 10
    error_message = "The batch size must be small, between 1 and 10."
  }

  assert {
    condition     = aws_lambda_function.worker["matching"].timeout >= aws_lambda_event_source_mapping.matching.batch_size * 15
    error_message = "The matching timeout must cover a full batch at 15 seconds per run."
  }

  assert {
    condition = (
      aws_lambda_event_source_mapping.matching.scaling_config[0].maximum_concurrency >= 2 &&
      aws_lambda_event_source_mapping.matching.scaling_config[0].maximum_concurrency <= aws_lambda_function.worker["matching"].reserved_concurrent_executions
    )
    error_message = "The mapping's maximum concurrency must be at least 2 and within the reserved concurrency."
  }
}

run "names_and_paths_follow_the_environment" {
  command = plan

  variables {
    environment = "staging"
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.function_name == "buzzscout-staging-${worker}" && fn.environment[0].variables["SSM_PARAMETER_PREFIX"] == "/buzzscout/staging/${worker}"
    ])
    error_message = "Function names and SSM prefixes must follow the environment."
  }

  assert {
    condition = alltrue([
      for worker, policy in aws_iam_role_policy.worker :
      contains(flatten([for statement in jsondecode(policy.policy).Statement : statement.Resource]), "arn:aws:ssm:eu-west-2:123456789012:parameter/buzzscout/staging/${worker}/*") &&
      contains(flatten([for statement in jsondecode(policy.policy).Statement : statement.Resource]), "arn:aws:logs:eu-west-2:123456789012:log-group:/aws/lambda/buzzscout-staging-${worker}:*")
    ])
    error_message = "Policy resources must follow the environment."
  }
}

run "each_function_runs_as_its_own_role_and_the_queue_feeds_matching" {
  command = apply

  override_resource {
    target          = aws_sqs_queue.search_run_requests
    override_during = apply
    values = {
      arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-search-run-requests"
    }
  }

  override_resource {
    target          = aws_sqs_queue.notifications
    override_during = apply
    values = {
      arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications"
    }
  }

  override_resource {
    target          = aws_sqs_queue.notifications_dead_letter
    override_during = apply
    values = {
      arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications-dlq"
    }
  }

  override_resource {
    target          = aws_sqs_queue.search_run_requests_dead_letter
    override_during = apply
    values = {
      arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-search-run-requests-dlq"
    }
  }

  override_resource {
    target = aws_iam_role.worker["ingestion"]
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-ingestion-role"
    }
  }

  override_resource {
    target = aws_iam_role.worker["embedding"]
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-embedding-role"
    }
  }

  override_resource {
    target = aws_iam_role.worker["matching"]
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-matching-role"
    }
  }

  override_resource {
    target = aws_iam_role.worker["notification"]
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-notification-role"
    }
  }

  override_resource {
    target = aws_iam_role.worker["retention"]
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-retention-role"
    }
  }

  override_resource {
    target = aws_lambda_function.worker["matching"]
    values = {
      arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-matching"
    }
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.role == aws_iam_role.worker[worker].arn
    ])
    error_message = "Each function must use its own worker's role."
  }

  assert {
    condition     = length(distinct([for worker, fn in aws_lambda_function.worker : fn.role])) == length(aws_lambda_function.worker)
    error_message = "The functions must not share a role."
  }

  assert {
    condition     = contains([aws_lambda_function.worker["matching"].function_name, aws_lambda_function.worker["matching"].arn], aws_lambda_event_source_mapping.matching.function_name)
    error_message = "The queue mapping must invoke the matching function."
  }
}

run "workers_run_unreserved_until_the_account_quota_allows_reservations" {
  command = plan

  variables {
    reserve_worker_concurrency = false
  }

  assert {
    condition = alltrue([
      for worker, fn in aws_lambda_function.worker :
      fn.reserved_concurrent_executions == null
    ])
    error_message = "Without reservations no worker may reserve concurrency, because a new account's quota of 10 leaves no room to reserve."
  }

  assert {
    condition     = aws_lambda_event_source_mapping.matching.scaling_config[0].maximum_concurrency == 5
    error_message = "The queue mapping must still cap matching at five concurrent runs."
  }
}

run "only_the_matching_worker_is_told_how_to_rank_search_runs_defaulting_to_hybrid" {
  command = plan

  assert {
    condition = toset([
      for worker, fn in aws_lambda_function.worker : worker
      if contains(keys(fn.environment[0].variables), "MATCHING_SCORING_METHOD")
    ]) == toset(["matching"])
    error_message = "Only the matching worker may set MATCHING_SCORING_METHOD."
  }

  assert {
    condition     = aws_lambda_function.worker["matching"].environment[0].variables["MATCHING_SCORING_METHOD"] == "hybrid"
    error_message = "Search runs must rank with hybrid by default."
  }
}

run "the_matching_worker_can_be_switched_to_rules_only" {
  command = plan

  variables {
    matching_scoring_method = "rules"
  }

  assert {
    condition     = aws_lambda_function.worker["matching"].environment[0].variables["MATCHING_SCORING_METHOD"] == "rules"
    error_message = "The matching worker must carry the chosen scoring method."
  }
}

run "an_unknown_scoring_method_is_refused" {
  command = plan

  variables {
    matching_scoring_method = "semantic"
  }

  expect_failures = [var.matching_scoring_method]
}
