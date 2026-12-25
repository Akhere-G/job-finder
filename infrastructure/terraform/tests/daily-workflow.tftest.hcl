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
  target          = aws_sqs_queue.notifications
  override_during = plan
  values = {
    arn = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications"
    url = "https://sqs.eu-west-2.amazonaws.com/123456789012/buzzscout-production-notifications"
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
  target          = aws_lambda_function.workflow["prepare-daily-run"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-prepare-daily-run"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["ingest-board"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-ingest-board"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["evaluate-ingestion"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-evaluate-ingestion"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["extract-job-insights"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-extract-job-insights"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["list-embedding-batches"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-list-embedding-batches"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["embed-jobs"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-embed-jobs"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["run-scheduled-search"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-run-scheduled-search"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["reconcile-notifications"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-reconcile-notifications"
  }
}

override_resource {
  target          = aws_lambda_function.workflow["summarise-daily-run"]
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-summarise-daily-run"
  }
}

override_resource {
  target          = aws_lambda_function.daily_workflow_starter
  override_during = plan
  values = {
    arn = "arn:aws:lambda:eu-west-2:123456789012:function:buzzscout-production-start-daily-workflow"
  }
}

override_resource {
  target          = aws_sfn_state_machine.daily_workflow
  override_during = plan
  values = {
    arn = "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow"
  }
}

override_resource {
  target          = aws_cloudwatch_log_group.daily_workflow
  override_during = plan
  values = {
    arn = "arn:aws:logs:eu-west-2:123456789012:log-group:/aws/vendedlogs/states/buzzscout-production-daily-workflow"
  }
}

override_resource {
  target          = aws_iam_role.daily_workflow_state_machine
  override_during = plan
  values = {
    arn = "arn:aws:iam::123456789012:role/buzzscout-production-daily-workflow-states-role"
  }
}

override_resource {
  target          = aws_iam_role.daily_workflow_scheduler
  override_during = plan
  values = {
    arn = "arn:aws:iam::123456789012:role/buzzscout-production-daily-workflow-scheduler-role"
  }
}

variables {
  budget_alert_emails        = ["alerts@example.com"]
  reserve_worker_concurrency = true
}

run "there_is_one_function_per_task_and_one_starter_with_production_names" {
  command = plan

  assert {
    condition = toset(keys(aws_lambda_function.workflow)) == toset([
      "prepare-daily-run",
      "ingest-board",
      "evaluate-ingestion",
      "extract-job-insights",
      "list-embedding-batches",
      "embed-jobs",
      "run-scheduled-search",
      "reconcile-notifications",
      "summarise-daily-run",
    ])
    error_message = "There must be one function for each of the nine state machine tasks."
  }

  assert {
    condition = alltrue([
      for task, fn in aws_lambda_function.workflow :
      fn.function_name == "buzzscout-production-${task}"
    ])
    error_message = "Task function names must be <name_prefix>-<task>."
  }

  assert {
    condition     = aws_lambda_function.daily_workflow_starter.function_name == "buzzscout-production-start-daily-workflow"
    error_message = "The starter must be named buzzscout-production-start-daily-workflow."
  }
}

run "every_function_runs_nodejs24_on_arm64_with_json_logs_in_its_own_group" {
  command = plan

  assert {
    condition = alltrue([
      for task, fn in merge(aws_lambda_function.workflow, { "start-daily-workflow" = aws_lambda_function.daily_workflow_starter }) :
      fn.runtime == "nodejs24.x" && toset(fn.architectures) == toset(["arm64"]) && fn.handler == "index.handler"
    ])
    error_message = "Every function must run nodejs24.x on arm64 with the index.handler entry point."
  }

  assert {
    condition = alltrue([
      for task, fn in merge(aws_lambda_function.workflow, { "start-daily-workflow" = aws_lambda_function.daily_workflow_starter }) :
      fn.logging_config[0].log_format == "JSON" && fn.logging_config[0].log_group == "/aws/lambda/buzzscout-production-${task}"
    ])
    error_message = "Every function must log JSON to /aws/lambda/<function name>."
  }

  assert {
    condition = (
      toset(keys(aws_cloudwatch_log_group.workflow)) == toset(keys(aws_lambda_function.workflow)) &&
      alltrue([
        for task, group in aws_cloudwatch_log_group.workflow :
        group.name == "/aws/lambda/buzzscout-production-${task}" && group.retention_in_days == 14
      ])
    )
    error_message = "Each task function needs its own log group with 14 days of retention."
  }

  assert {
    condition = (
      aws_cloudwatch_log_group.daily_workflow_starter.name == "/aws/lambda/buzzscout-production-start-daily-workflow" &&
      aws_cloudwatch_log_group.daily_workflow_starter.retention_in_days == 14
    )
    error_message = "The starter needs its own log group with 14 days of retention."
  }
}

run "task_timeouts_fit_inside_the_state_machine_task_timeouts" {
  command = plan

  assert {
    condition = alltrue([
      for placeholder, task in {
        PrepareDailyRun        = "prepare-daily-run"
        IngestBoard            = "ingest-board"
        EvaluateIngestion      = "evaluate-ingestion"
        ExtractJobInsights     = "extract-job-insights"
        ListEmbeddingBatches   = "list-embedding-batches"
        EmbedJobs              = "embed-jobs"
        RunScheduledSearch     = "run-scheduled-search"
        ReconcileNotifications = "reconcile-notifications"
        SummariseDailyRun      = "summarise-daily-run"
        } : (
        aws_lambda_function.workflow[task].timeout <= min([for found in regexall("\"FunctionName\": \"\\$\\{(\\w+)FunctionArn\\}\"[\\s\\S]*?\"TimeoutSeconds\": (\\d+)", file("${path.module}/../step-functions/daily-workflow.asl.json")) : tonumber(found[1]) if found[0] == placeholder]...)
      )
    ])
    error_message = "A Lambda timeout must not exceed the TimeoutSeconds of the state machine task that calls it."
  }

  assert {
    condition = alltrue([
      for task, fn in aws_lambda_function.workflow :
      fn.timeout >= 30
    ])
    error_message = "Every task function needs at least 30 seconds."
  }

  assert {
    condition     = aws_lambda_function.daily_workflow_starter.timeout >= 30 && aws_lambda_function.daily_workflow_starter.timeout <= 60
    error_message = "The starter needs 30 to 60 seconds."
  }
}

run "memory_is_bounded_and_the_database_tasks_get_room_to_work" {
  command = plan

  assert {
    condition = alltrue([
      for task, fn in merge(aws_lambda_function.workflow, { "start-daily-workflow" = aws_lambda_function.daily_workflow_starter }) :
      fn.memory_size >= 256 && fn.memory_size <= 2048
    ])
    error_message = "Memory must be between 256 and 2048 MB."
  }
}

run "environment_holds_only_non_secret_settings" {
  command = plan

  assert {
    condition = alltrue([
      for task, fn in aws_lambda_function.workflow :
      alltrue([for key, value in try(fn.environment[0].variables, {}) : contains(["SSM_PARAMETER_PREFIX", "NODE_OPTIONS", "NOTIFICATIONS_QUEUE_URL", "MATCHING_SCORING_METHOD", "JOB_INSIGHTS_MODEL"], key)])
    ])
    error_message = "Task functions may only set SSM_PARAMETER_PREFIX, NODE_OPTIONS, NOTIFICATIONS_QUEUE_URL, MATCHING_SCORING_METHOD and JOB_INSIGHTS_MODEL."
  }

  assert {
    condition = toset([
      for task, fn in aws_lambda_function.workflow : task
      if contains(keys(try(fn.environment[0].variables, {})), "JOB_INSIGHTS_MODEL")
      ]) == toset(["extract-job-insights"]) && (
      aws_lambda_function.workflow["extract-job-insights"].environment[0].variables["JOB_INSIGHTS_MODEL"] == "nova-micro"
    )
    error_message = "Only extract-job-insights is told which insight model to use, nova-micro by default."
  }

  assert {
    condition = toset([
      for task, fn in aws_lambda_function.workflow : task
      if contains(keys(try(fn.environment[0].variables, {})), "MATCHING_SCORING_METHOD")
      ]) == toset(["run-scheduled-search"]) && (
      aws_lambda_function.workflow["run-scheduled-search"].environment[0].variables["MATCHING_SCORING_METHOD"] == "hybrid"
    )
    error_message = "Only run-scheduled-search is told how to rank search runs, hybrid by default; embed-jobs keeps embedding either way."
  }

  assert {
    condition = toset([
      for task, fn in aws_lambda_function.workflow : task
      if contains(keys(try(fn.environment[0].variables, {})), "NOTIFICATIONS_QUEUE_URL")
      ]) == toset(["run-scheduled-search", "reconcile-notifications"]) && alltrue([
      for task in ["run-scheduled-search", "reconcile-notifications"] :
      aws_lambda_function.workflow[task].environment[0].variables["NOTIFICATIONS_QUEUE_URL"] == "https://sqs.eu-west-2.amazonaws.com/123456789012/buzzscout-production-notifications"
    ])
    error_message = "Only run-scheduled-search and reconcile-notifications publish digest requests, to the notifications queue."
  }

  assert {
    condition = alltrue([
      for task in ["prepare-daily-run", "ingest-board", "extract-job-insights", "list-embedding-batches", "embed-jobs", "run-scheduled-search", "reconcile-notifications", "summarise-daily-run"] :
      aws_lambda_function.workflow[task].environment[0].variables["SSM_PARAMETER_PREFIX"] == "/buzzscout/production/workflow"
    ])
    error_message = "Database tasks must read /buzzscout/production/workflow."
  }

  assert {
    condition = alltrue([
      for task in ["evaluate-ingestion"] :
      !contains(keys(try(aws_lambda_function.workflow[task].environment[0].variables, {})), "SSM_PARAMETER_PREFIX")
    ])
    error_message = "The pure evaluate-ingestion task must not be given a parameter prefix."
  }

  assert {
    condition     = toset(keys(aws_lambda_function.daily_workflow_starter.environment[0].variables)) == toset(["STATE_MACHINE_ARN"])
    error_message = "The starter may set only STATE_MACHINE_ARN."
  }

  assert {
    condition     = aws_lambda_function.daily_workflow_starter.environment[0].variables["STATE_MACHINE_ARN"] == "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow"
    error_message = "The starter must target the daily workflow state machine."
  }

  assert {
    condition = alltrue(flatten([
      for task, fn in merge(aws_lambda_function.workflow, { "start-daily-workflow" = aws_lambda_function.daily_workflow_starter }) : [
        for key, value in try(fn.environment[0].variables, {}) :
        !can(regex("(?i)secret|token|password|database_url|api_key|postgres", "${key}=${value}"))
      ]
    ]))
    error_message = "No environment variable name or value may look like a secret."
  }
}

run "package_comes_from_the_worker_packages_variable_or_the_build_output" {
  command = plan

  variables {
    worker_packages = {
      "prepare-daily-run" = {
        filename         = "dist/workers/prepare-daily-run.zip"
        source_code_hash = "cHJlcGFyZS1oYXNo"
      }
      "start-daily-workflow" = {
        filename         = "dist/workers/start-daily-workflow.zip"
        source_code_hash = "c3RhcnQtaGFzaA=="
      }
    }
  }

  assert {
    condition = (
      aws_lambda_function.workflow["prepare-daily-run"].filename == "dist/workers/prepare-daily-run.zip" &&
      aws_lambda_function.workflow["prepare-daily-run"].source_code_hash == "cHJlcGFyZS1oYXNo" &&
      aws_lambda_function.daily_workflow_starter.filename == "dist/workers/start-daily-workflow.zip" &&
      aws_lambda_function.daily_workflow_starter.source_code_hash == "c3RhcnQtaGFzaA=="
    )
    error_message = "A function must deploy the filename and hash given for its name in worker_packages."
  }

  assert {
    condition     = endswith(aws_lambda_function.workflow["embed-jobs"].filename, "dist/workers/embed-jobs.zip")
    error_message = "A function without a package entry must default to dist/workers/<task>.zip."
  }
}

run "every_function_has_its_own_role_that_only_lambda_can_assume" {
  command = plan

  assert {
    condition = (
      toset(keys(aws_iam_role.workflow)) == toset(keys(aws_lambda_function.workflow)) &&
      length(distinct(concat(
        [for task, role in aws_iam_role.workflow : role.name],
        [aws_iam_role.daily_workflow_starter.name]
      ))) == 10
    )
    error_message = "Each of the ten functions needs its own role."
  }

  assert {
    condition = alltrue([
      for role in concat(values(aws_iam_role.workflow), [aws_iam_role.daily_workflow_starter]) : (
        length(jsondecode(role.assume_role_policy).Statement) == 1 &&
        jsondecode(role.assume_role_policy).Statement[0].Effect == "Allow" &&
        flatten([jsondecode(role.assume_role_policy).Statement[0].Action]) == ["sts:AssumeRole"] &&
        flatten([jsondecode(role.assume_role_policy).Statement[0].Principal.Service]) == ["lambda.amazonaws.com"]
      )
    ])
    error_message = "Only lambda.amazonaws.com may assume a function role."
  }

  assert {
    condition = alltrue([
      for role in concat(
        values(aws_iam_role.workflow),
        [aws_iam_role.daily_workflow_starter, aws_iam_role.daily_workflow_state_machine, aws_iam_role.daily_workflow_scheduler]
      ) : startswith(role.name, "buzzscout-production-")
    ])
    error_message = "Role names must start with buzzscout-production- to stay inside the apply role's permissions."
  }
}

run "no_function_policy_uses_a_wildcard_action_or_a_bare_wildcard_resource" {
  command = plan

  assert {
    condition = alltrue(flatten([
      for policy in concat(values(aws_iam_role_policy.workflow), [aws_iam_role_policy.daily_workflow_starter]) : [
        for statement in jsondecode(policy.policy).Statement : (
          statement.Effect == "Allow" &&
          alltrue([for action in flatten([statement.Action]) : !strcontains(action, "*")]) &&
          alltrue([for resource in flatten([statement.Resource]) : resource != "*" && startswith(resource, "arn:aws:")])
        )
      ]
    ]))
    error_message = "Every statement must allow named actions on named ARNs."
  }

  assert {
    condition = alltrue([
      for task, policy in aws_iam_role_policy.workflow :
      policy.role == aws_iam_role.workflow[task].name
    ])
    error_message = "Each policy must be attached to its own function's role."
  }

  assert {
    condition     = aws_iam_role_policy.daily_workflow_starter.role == aws_iam_role.daily_workflow_starter.name
    error_message = "The starter policy must be attached to the starter role."
  }
}

run "database_tasks_read_only_the_workflow_parameters_and_the_pure_tasks_read_none" {
  command = plan

  assert {
    condition = alltrue([
      for task in ["prepare-daily-run", "ingest-board", "extract-job-insights", "list-embedding-batches", "embed-jobs", "run-scheduled-search", "reconcile-notifications", "summarise-daily-run"] : (
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "ssm:")])
        ])) == toset(["arn:aws:ssm:eu-west-2:123456789012:parameter/buzzscout/production/workflow/*"]) &&
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "ssm:")])
        ])) == toset(["ssm:GetParameters"])
      )
    ])
    error_message = "Database tasks must be allowed ssm:GetParameters on the workflow parameter path and nothing else in SSM."
  }

  assert {
    condition = !anytrue(flatten([
      for task in ["evaluate-ingestion"] : [
        for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
        [for action in flatten([statement.Action]) : !startswith(action, "logs:")]
      ]
    ]))
    error_message = "The pure tasks must have log permissions only."
  }
}

run "only_the_digest_publishers_may_send_to_the_notifications_queue" {
  command = plan

  assert {
    condition = toset([
      for task, policy in aws_iam_role_policy.workflow : task
      if anytrue(flatten([
        for statement in jsondecode(policy.policy).Statement :
        [for action in flatten([statement.Action]) : startswith(action, "sqs:")]
      ]))
    ]) == toset(["run-scheduled-search", "reconcile-notifications"])
    error_message = "Only run-scheduled-search and reconcile-notifications may use SQS."
  }

  assert {
    condition = alltrue([
      for task in ["run-scheduled-search", "reconcile-notifications"] : (
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "sqs:")])
        ])) == toset(["sqs:SendMessage"]) &&
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "sqs:")])
        ])) == toset(["arn:aws:sqs:eu-west-2:123456789012:buzzscout-production-notifications"])
      )
    ])
    error_message = "The digest publishers may only send messages to the notifications queue."
  }
}

run "each_function_writes_only_its_own_log_group" {
  command = plan

  assert {
    condition = alltrue([
      for task, policy in aws_iam_role_policy.workflow : (
        toset(flatten([
          for statement in jsondecode(policy.policy).Statement :
          flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "logs:")])
        ])) == toset(["arn:aws:logs:eu-west-2:123456789012:log-group:/aws/lambda/buzzscout-production-${task}:*"]) &&
        toset(flatten([
          for statement in jsondecode(policy.policy).Statement :
          flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "logs:")])
        ])) == toset(["logs:CreateLogStream", "logs:PutLogEvents"])
      )
    ])
    error_message = "Task functions may only CreateLogStream and PutLogEvents on their own log group."
  }

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_starter.policy).Statement :
        flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "logs:")])
      ])) == toset(["arn:aws:logs:eu-west-2:123456789012:log-group:/aws/lambda/buzzscout-production-start-daily-workflow:*"]) &&
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_starter.policy).Statement :
        flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "logs:")])
      ])) == toset(["logs:CreateLogStream", "logs:PutLogEvents"])
    )
    error_message = "The starter may only CreateLogStream and PutLogEvents on its own log group."
  }
}

run "bedrock_access_is_limited_to_each_task_s_own_model" {
  command = plan

  assert {
    condition = toset([
      for task, policy in aws_iam_role_policy.workflow : task
      if anytrue(flatten([
        for statement in jsondecode(policy.policy).Statement :
        [for action in flatten([statement.Action]) : startswith(action, "bedrock:")]
      ]))
    ]) == toset(["embed-jobs", "run-scheduled-search", "extract-job-insights"])
    error_message = "Only embed-jobs, run-scheduled-search and extract-job-insights may use Bedrock."
  }

  assert {
    condition = alltrue([
      for task in ["embed-jobs", "run-scheduled-search"] : (
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "bedrock:")])
        ])) == toset(["arn:aws:bedrock:eu-west-2::foundation-model/amazon.titan-embed-text-v2:0"]) &&
        toset(flatten([
          for statement in jsondecode(aws_iam_role_policy.workflow[task].policy).Statement :
          flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "bedrock:")])
        ])) == toset(["bedrock:InvokeModel"])
      )
    ])
    error_message = "Bedrock access must be InvokeModel on the Titan Text Embeddings V2 model in eu-west-2 only."
  }

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.workflow["extract-job-insights"].policy).Statement :
        flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "bedrock:")])
      ])) == toset(["arn:aws:bedrock:eu-west-2::foundation-model/amazon.nova-micro-v1:0"]) &&
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.workflow["extract-job-insights"].policy).Statement :
        flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "bedrock:")])
      ])) == toset(["bedrock:InvokeModel"])
    )
    error_message = "extract-job-insights may only InvokeModel on Amazon Nova Micro in eu-west-2."
  }
}

run "the_starter_can_only_start_the_daily_workflow_and_touches_no_parameters_or_database" {
  command = plan

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_starter.policy).Statement :
        flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "states:")])
      ])) == toset(["states:StartExecution"]) &&
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_starter.policy).Statement :
        flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "states:")])
      ])) == toset(["arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow"])
    )
    error_message = "The starter may only call states:StartExecution on the daily workflow state machine."
  }

  assert {
    condition = alltrue(flatten([
      for statement in jsondecode(aws_iam_role_policy.daily_workflow_starter.policy).Statement :
      [for action in flatten([statement.Action]) : contains(["states", "logs"], split(":", action)[0])]
    ]))
    error_message = "The starter may only use Step Functions and CloudWatch Logs permissions."
  }
}

run "reserved_concurrency_is_applied_only_when_the_variable_is_true" {
  command = plan

  assert {
    condition = (
      aws_lambda_function.workflow["ingest-board"].reserved_concurrent_executions == 4 &&
      aws_lambda_function.workflow["embed-jobs"].reserved_concurrent_executions == 2 &&
      aws_lambda_function.workflow["run-scheduled-search"].reserved_concurrent_executions == 4
    )
    error_message = "With reservations on, ingest-board must reserve 4, embed-jobs 2 and run-scheduled-search 4."
  }

  assert {
    condition = alltrue([
      for task in ["prepare-daily-run", "evaluate-ingestion", "extract-job-insights", "list-embedding-batches", "reconcile-notifications", "summarise-daily-run"] :
      aws_lambda_function.workflow[task].reserved_concurrent_executions == null
    ])
    error_message = "Only the three fan-out tasks reserve concurrency."
  }

  assert {
    condition     = aws_lambda_function.daily_workflow_starter.reserved_concurrent_executions == null
    error_message = "The starter runs once a day and must not reserve concurrency."
  }

  assert {
    condition     = sum([for task, fn in aws_lambda_function.workflow : coalesce(fn.reserved_concurrent_executions, 0)]) <= 10
    error_message = "Total reserved concurrency for the workflow tasks must stay at 10 or below to bound database connections."
  }
}

run "no_function_reserves_concurrency_until_the_account_quota_allows_it" {
  command = plan

  variables {
    reserve_worker_concurrency = false
  }

  assert {
    condition = alltrue([
      for task, fn in merge(aws_lambda_function.workflow, { "start-daily-workflow" = aws_lambda_function.daily_workflow_starter }) :
      fn.reserved_concurrent_executions == null
    ])
    error_message = "Without reservations no function may reserve concurrency."
  }
}

run "the_state_machine_is_a_standard_one_with_every_function_arn_resolved" {
  command = plan

  assert {
    condition     = aws_sfn_state_machine.daily_workflow.name == "buzzscout-production-daily-workflow" && aws_sfn_state_machine.daily_workflow.type == "STANDARD"
    error_message = "The state machine must be a STANDARD machine named buzzscout-production-daily-workflow."
  }

  assert {
    condition     = !strcontains(aws_sfn_state_machine.daily_workflow.definition, "$${")
    error_message = "The definition must contain no unresolved template placeholder."
  }

  assert {
    condition = alltrue([
      for task, fn in aws_lambda_function.workflow :
      strcontains(aws_sfn_state_machine.daily_workflow.definition, "\"${fn.arn}\"")
    ])
    error_message = "The definition must call every task function by its ARN."
  }

  assert {
    condition     = !strcontains(aws_sfn_state_machine.daily_workflow.definition, aws_lambda_function.daily_workflow_starter.arn)
    error_message = "The state machine must not call the starter."
  }

  assert {
    condition     = jsondecode(aws_sfn_state_machine.daily_workflow.definition).StartAt == "PrepareDailyRun" && jsondecode(aws_sfn_state_machine.daily_workflow.definition).TimeoutSeconds == 14400
    error_message = "The deployed definition must be the reviewed daily workflow definition."
  }

  assert {
    condition     = aws_sfn_state_machine.daily_workflow.role_arn == aws_iam_role.daily_workflow_state_machine.arn
    error_message = "The state machine must run as its own role."
  }
}

run "the_state_machine_logs_errors_only_to_its_own_log_group_without_execution_data" {
  command = plan

  assert {
    condition = (
      aws_sfn_state_machine.daily_workflow.logging_configuration[0].level == "ERROR" &&
      aws_sfn_state_machine.daily_workflow.logging_configuration[0].include_execution_data == false &&
      aws_sfn_state_machine.daily_workflow.logging_configuration[0].log_destination == "${aws_cloudwatch_log_group.daily_workflow.arn}:*"
    )
    error_message = "Logging must be at ERROR level, exclude execution data and write to the daily workflow log group."
  }

  assert {
    condition = (
      aws_cloudwatch_log_group.daily_workflow.name == "/aws/vendedlogs/states/buzzscout-production-daily-workflow" &&
      aws_cloudwatch_log_group.daily_workflow.retention_in_days == 14
    )
    error_message = "The state machine log group must be a vended log group with 14 days of retention."
  }
}

run "the_state_machine_role_is_assumed_by_step_functions_and_invokes_exactly_the_nine_functions" {
  command = plan

  assert {
    condition = (
      length(jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement) == 1 &&
      jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Effect == "Allow" &&
      flatten([jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Action]) == ["sts:AssumeRole"] &&
      flatten([jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Principal.Service]) == ["states.amazonaws.com"]
    )
    error_message = "Only states.amazonaws.com may assume the state machine role."
  }

  assert {
    condition = (
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_state_machine.policy).Statement :
        flatten([statement.Resource]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "lambda:")])
      ])) == toset([for task, fn in aws_lambda_function.workflow : fn.arn]) &&
      toset(flatten([
        for statement in jsondecode(aws_iam_role_policy.daily_workflow_state_machine.policy).Statement :
        flatten([statement.Action]) if anytrue([for action in flatten([statement.Action]) : startswith(action, "lambda:")])
      ])) == toset(["lambda:InvokeFunction"])
    )
    error_message = "The state machine may only lambda:InvokeFunction on the nine task functions."
  }

  assert {
    condition = alltrue(flatten([
      for statement in jsondecode(aws_iam_role_policy.daily_workflow_state_machine.policy).Statement : [
        for action in flatten([statement.Action]) : (
          !strcontains(action, "*") &&
          contains(["lambda", "logs"], split(":", action)[0])
        )
      ]
    ]))
    error_message = "The state machine role may only use Lambda invoke and CloudWatch Logs delivery permissions, with no action wildcard."
  }

  assert {
    condition = alltrue(flatten([
      for statement in jsondecode(aws_iam_role_policy.daily_workflow_state_machine.policy).Statement : [
        for resource in flatten([statement.Resource]) :
        resource != "*" || alltrue([for action in flatten([statement.Action]) : startswith(action, "logs:")])
      ]
    ]))
    error_message = "A bare wildcard resource is allowed only for the CloudWatch Logs delivery actions that AWS requires it for."
  }

  assert {
    condition     = aws_iam_role_policy.daily_workflow_state_machine.role == aws_iam_role.daily_workflow_state_machine.name
    error_message = "The state machine policy must be attached to the state machine role."
  }
}

run "the_schedule_starts_the_starter_at_five_london_time_every_day" {
  command = plan

  assert {
    condition = (
      aws_scheduler_schedule.daily_workflow.name == "buzzscout-production-daily-workflow" &&
      aws_scheduler_schedule.daily_workflow.schedule_expression == "cron(0 5 * * ? *)" &&
      aws_scheduler_schedule.daily_workflow.schedule_expression_timezone == "Europe/London" &&
      aws_scheduler_schedule.daily_workflow.state == "ENABLED"
    )
    error_message = "The schedule must be enabled and run cron(0 5 * * ? *) in Europe/London."
  }

  assert {
    condition     = aws_scheduler_schedule.daily_workflow.flexible_time_window[0].mode == "OFF"
    error_message = "The schedule must not use a flexible time window."
  }

  assert {
    condition = (
      aws_scheduler_schedule.daily_workflow.target[0].arn == aws_lambda_function.daily_workflow_starter.arn &&
      aws_scheduler_schedule.daily_workflow.target[0].role_arn == aws_iam_role.daily_workflow_scheduler.arn
    )
    error_message = "The schedule must invoke the starter through the scheduler role."
  }

  assert {
    condition     = aws_scheduler_schedule.daily_workflow.target[0].input == "{\"scheduledTime\":\"<aws.scheduler.scheduled-time>\"}"
    error_message = "The schedule must pass the literal scheduled-time context attribute, not an escaped one."
  }

  assert {
    condition     = aws_scheduler_schedule.daily_workflow.target[0].retry_policy[0].maximum_retry_attempts <= 2
    error_message = "The schedule may retry at most twice."
  }
}

run "the_scheduler_role_can_only_invoke_the_starter" {
  command = plan

  assert {
    condition = (
      length(jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement) == 1 &&
      jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Effect == "Allow" &&
      flatten([jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Action]) == ["sts:AssumeRole"] &&
      flatten([jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Principal.Service]) == ["scheduler.amazonaws.com"]
    )
    error_message = "Only scheduler.amazonaws.com may assume the scheduler role."
  }

  assert {
    condition = (
      length(jsondecode(aws_iam_role_policy.daily_workflow_scheduler.policy).Statement) == 1 &&
      jsondecode(aws_iam_role_policy.daily_workflow_scheduler.policy).Statement[0].Effect == "Allow" &&
      flatten([jsondecode(aws_iam_role_policy.daily_workflow_scheduler.policy).Statement[0].Action]) == ["lambda:InvokeFunction"] &&
      flatten([jsondecode(aws_iam_role_policy.daily_workflow_scheduler.policy).Statement[0].Resource]) == [aws_lambda_function.daily_workflow_starter.arn]
    )
    error_message = "The scheduler may only lambda:InvokeFunction the starter."
  }

  assert {
    condition     = aws_iam_role_policy.daily_workflow_scheduler.role == aws_iam_role.daily_workflow_scheduler.name
    error_message = "The scheduler policy must be attached to the scheduler role."
  }
}

run "names_follow_the_environment" {
  command = plan

  variables {
    environment = "staging"
  }

  assert {
    condition = alltrue([
      for task, fn in aws_lambda_function.workflow :
      fn.function_name == "buzzscout-staging-${task}"
    ])
    error_message = "Function names must follow the environment."
  }

  assert {
    condition = (
      aws_lambda_function.workflow["prepare-daily-run"].environment[0].variables["SSM_PARAMETER_PREFIX"] == "/buzzscout/staging/workflow" &&
      aws_sfn_state_machine.daily_workflow.name == "buzzscout-staging-daily-workflow" &&
      aws_scheduler_schedule.daily_workflow.name == "buzzscout-staging-daily-workflow" &&
      aws_lambda_function.daily_workflow_starter.function_name == "buzzscout-staging-start-daily-workflow"
    )
    error_message = "Parameter paths, the state machine, the schedule and the starter must follow the environment."
  }
}

run "the_states_and_scheduler_roles_can_only_be_assumed_for_this_account_and_resource" {
  command = plan

  assert {
    condition = (
      jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Condition.StringEquals["aws:SourceAccount"] == "123456789012" &&
      jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Condition.ArnLike["aws:SourceArn"] == "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow"
    )
    error_message = "The state machine role trust must be limited to this account and to the daily workflow state machine."
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Condition.StringEquals["aws:SourceAccount"] == "123456789012" &&
      jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Condition.ArnLike["aws:SourceArn"] == "arn:aws:scheduler:eu-west-2:123456789012:schedule-group/default"
    )
    error_message = "The scheduler role trust must be limited to this account and to the default schedule group, the only source ARN EventBridge Scheduler accepts."
  }

  assert {
    condition = alltrue([
      for role in [aws_iam_role.daily_workflow_state_machine, aws_iam_role.daily_workflow_scheduler] :
      length(jsondecode(role.assume_role_policy).Statement) == 1 &&
      !strcontains(role.assume_role_policy, "*")
    ])
    error_message = "Each service trust must stay one statement with no wildcard."
  }
}

run "the_service_trust_conditions_follow_the_environment" {
  command = plan

  variables {
    environment = "staging"
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.daily_workflow_state_machine.assume_role_policy).Statement[0].Condition.ArnLike["aws:SourceArn"] == "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-staging-daily-workflow" &&
      jsondecode(aws_iam_role.daily_workflow_scheduler.assume_role_policy).Statement[0].Condition.ArnLike["aws:SourceArn"] == "arn:aws:scheduler:eu-west-2:123456789012:schedule-group/default"
    )
    error_message = "The state machine source ARN must follow the environment's name and the scheduler source ARN must be the default schedule group."
  }
}

run "the_insight_model_switch_can_turn_nova_micro_off" {
  command = plan

  variables {
    job_insights_model = "rules"
  }

  assert {
    condition     = aws_lambda_function.workflow["extract-job-insights"].environment[0].variables["JOB_INSIGHTS_MODEL"] == "rules"
    error_message = "job_insights_model must reach extract-job-insights as JOB_INSIGHTS_MODEL."
  }
}

run "the_insight_model_switch_rejects_an_unknown_model" {
  command = plan

  variables {
    job_insights_model = "claude"
  }

  expect_failures = [var.job_insights_model]
}
