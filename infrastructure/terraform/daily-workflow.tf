locals {
  workflow_parameter_prefix      = "/buzzscout/${var.environment}/workflow"
  workflow_parameter_arn         = "arn:aws:ssm:${var.region}:${local.account_id}:parameter${local.workflow_parameter_prefix}/*"
  daily_workflow_name            = "${local.name_prefix}-daily-workflow"
  daily_workflow_starter_name    = "${local.name_prefix}-start-daily-workflow"
  daily_workflow_log_group_name  = "/aws/vendedlogs/states/${local.daily_workflow_name}"
  daily_workflow_schedule        = "cron(0 5 * * ? *)"
  daily_workflow_timezone        = "Europe/London"
  daily_workflow_schedule_input  = "{\"scheduledTime\":\"<aws.scheduler.scheduled-time>\"}"
  daily_workflow_retry_attempts  = 2
  daily_workflow_retry_max_age_s = 3600

  workflow_starter = {
    timeout_seconds = 30
    memory_mb       = 256
  }

  workflow_tasks = {
    prepare-daily-run = {
      placeholder          = "PrepareDailyRun"
      timeout_seconds      = 120
      memory_mb            = 512
      reserved_concurrency = null
      uses_database        = true
      uses_bedrock         = false
      publishes_digests    = false
    }
    ingest-board = {
      placeholder          = "IngestBoard"
      timeout_seconds      = 240
      memory_mb            = 512
      reserved_concurrency = 4
      uses_database        = true
      uses_bedrock         = false
      publishes_digests    = false
    }
    evaluate-ingestion = {
      placeholder          = "EvaluateIngestion"
      timeout_seconds      = 30
      memory_mb            = 256
      reserved_concurrency = null
      uses_database        = false
      uses_bedrock         = false
      publishes_digests    = false
    }
    extract-job-insights = {
      placeholder          = "ExtractJobInsights"
      timeout_seconds      = 900
      memory_mb            = 512
      reserved_concurrency = null
      uses_database        = true
      uses_bedrock         = true
      publishes_digests    = false
    }
    list-embedding-batches = {
      placeholder          = "ListEmbeddingBatches"
      timeout_seconds      = 60
      memory_mb            = 512
      reserved_concurrency = null
      uses_database        = true
      uses_bedrock         = false
      publishes_digests    = false
    }
    embed-jobs = {
      placeholder          = "EmbedJobs"
      timeout_seconds      = 240
      memory_mb            = 512
      reserved_concurrency = 2
      uses_database        = true
      uses_bedrock         = true
      publishes_digests    = false
    }
    run-scheduled-search = {
      placeholder          = "RunScheduledSearch"
      timeout_seconds      = 240
      memory_mb            = 512
      reserved_concurrency = 4
      uses_database        = true
      uses_bedrock         = true
      publishes_digests    = true
    }
    reconcile-notifications = {
      placeholder          = "ReconcileNotifications"
      timeout_seconds      = 60
      memory_mb            = 256
      reserved_concurrency = null
      uses_database        = true
      uses_bedrock         = false
      publishes_digests    = true
    }
    summarise-daily-run = {
      placeholder          = "SummariseDailyRun"
      timeout_seconds      = 60
      memory_mb            = 512
      reserved_concurrency = null
      uses_database        = true
      uses_bedrock         = false
      publishes_digests    = false
    }
  }

  job_insights_model_arn = "arn:aws:bedrock:${var.region}::foundation-model/amazon.nova-micro-v1:0"

  workflow_bedrock_model_arns = {
    extract-job-insights = local.job_insights_model_arn
  }

  job_insights_functions   = toset(["extract-job-insights"])
  job_insights_environment = { JOB_INSIGHTS_MODEL = var.job_insights_model }

  workflow_function_names = {
    for task, settings in local.workflow_tasks : task => "${local.name_prefix}-${task}"
  }

  workflow_log_stream_arns = {
    for task, name in local.workflow_function_names : task => "arn:aws:logs:${var.region}:${local.account_id}:log-group:/aws/lambda/${name}:*"
  }

  workflow_policy_statements = {
    for task, settings in local.workflow_tasks : task => concat(
      [
        {
          Effect   = "Allow"
          Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
          Resource = [local.workflow_log_stream_arns[task]]
        },
      ],
      settings.uses_database ? [
        {
          Effect   = "Allow"
          Action   = ["ssm:GetParameters"]
          Resource = [local.workflow_parameter_arn]
        },
      ] : [],
      settings.uses_bedrock ? [
        {
          Effect   = "Allow"
          Action   = ["bedrock:InvokeModel"]
          Resource = [lookup(local.workflow_bedrock_model_arns, task, local.titan_embedding_model_arn)]
        },
      ] : [],
      settings.publishes_digests ? [
        {
          Effect   = "Allow"
          Action   = ["sqs:SendMessage"]
          Resource = [aws_sqs_queue.notifications.arn]
        },
      ] : [],
    )
  }

  workflow_function_arn_placeholders = {
    for task, settings in local.workflow_tasks : "${settings.placeholder}FunctionArn" => aws_lambda_function.workflow[task].arn
  }

  daily_workflow_state_machine_arn  = "arn:aws:states:${var.region}:${local.account_id}:stateMachine:${local.daily_workflow_name}"
  daily_workflow_schedule_group_arn = "arn:aws:scheduler:${var.region}:${local.account_id}:schedule-group/default"

  lambda_assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Action    = ["sts:AssumeRole"]
        Principal = { Service = ["lambda.amazonaws.com"] }
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "workflow" {
  for_each = local.workflow_tasks

  name              = "/aws/lambda/${local.workflow_function_names[each.key]}"
  retention_in_days = local.worker_log_retention_days
}

resource "aws_iam_role" "workflow" {
  for_each = local.workflow_tasks

  name               = "${local.workflow_function_names[each.key]}-role"
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy" "workflow" {
  for_each = local.workflow_tasks

  name = "${local.workflow_function_names[each.key]}-policy"
  role = aws_iam_role.workflow[each.key].name

  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = local.workflow_policy_statements[each.key]
  })
}

resource "aws_lambda_function" "workflow" {
  for_each = local.workflow_tasks

  function_name = local.workflow_function_names[each.key]
  role          = aws_iam_role.workflow[each.key].arn
  runtime       = "nodejs24.x"
  architectures = ["arm64"]
  handler       = "index.handler"
  timeout       = each.value.timeout_seconds
  memory_size   = each.value.memory_mb

  filename         = try(var.worker_packages[each.key].filename, "${path.root}/../../dist/workers/${each.key}.zip")
  source_code_hash = try(var.worker_packages[each.key].source_code_hash, null)

  reserved_concurrent_executions = var.reserve_worker_concurrency ? each.value.reserved_concurrency : null

  dynamic "environment" {
    for_each = each.value.uses_database ? [local.workflow_parameter_prefix] : []

    content {
      variables = merge(
        { SSM_PARAMETER_PREFIX = environment.value },
        each.value.publishes_digests ? { NOTIFICATIONS_QUEUE_URL = aws_sqs_queue.notifications.url } : {},
        contains(local.search_run_ranking_functions, each.key) ? local.search_run_ranking_environment : {},
        contains(local.job_insights_functions, each.key) ? local.job_insights_environment : {},
      )
    }
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.workflow[each.key].name
  }

  depends_on = [aws_iam_role_policy.workflow]
}

resource "aws_cloudwatch_log_group" "daily_workflow_starter" {
  name              = "/aws/lambda/${local.daily_workflow_starter_name}"
  retention_in_days = local.worker_log_retention_days
}

resource "aws_iam_role" "daily_workflow_starter" {
  name               = "${local.daily_workflow_starter_name}-role"
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy" "daily_workflow_starter" {
  name = "${local.daily_workflow_starter_name}-policy"
  role = aws_iam_role.daily_workflow_starter.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = ["arn:aws:logs:${var.region}:${local.account_id}:log-group:/aws/lambda/${local.daily_workflow_starter_name}:*"]
      },
      {
        Effect   = "Allow"
        Action   = ["states:StartExecution"]
        Resource = [aws_sfn_state_machine.daily_workflow.arn]
      },
    ]
  })
}

resource "aws_lambda_function" "daily_workflow_starter" {
  function_name = local.daily_workflow_starter_name
  role          = aws_iam_role.daily_workflow_starter.arn
  runtime       = "nodejs24.x"
  architectures = ["arm64"]
  handler       = "index.handler"
  timeout       = local.workflow_starter.timeout_seconds
  memory_size   = local.workflow_starter.memory_mb

  filename         = try(var.worker_packages["start-daily-workflow"].filename, "${path.root}/../../dist/workers/start-daily-workflow.zip")
  source_code_hash = try(var.worker_packages["start-daily-workflow"].source_code_hash, null)

  environment {
    variables = {
      STATE_MACHINE_ARN = aws_sfn_state_machine.daily_workflow.arn
    }
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.daily_workflow_starter.name
  }

  depends_on = [aws_iam_role_policy.daily_workflow_starter]
}

resource "aws_cloudwatch_log_group" "daily_workflow" {
  name              = local.daily_workflow_log_group_name
  retention_in_days = local.worker_log_retention_days
}

resource "aws_iam_role" "daily_workflow_state_machine" {
  name = "${local.daily_workflow_name}-states-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Action    = ["sts:AssumeRole"]
        Principal = { Service = ["states.amazonaws.com"] }
        Condition = {
          StringEquals = { "aws:SourceAccount" = local.account_id }
          ArnLike      = { "aws:SourceArn" = local.daily_workflow_state_machine_arn }
        }
      },
    ]
  })
}

resource "aws_iam_role_policy" "daily_workflow_state_machine" {
  name = "${local.daily_workflow_name}-states-policy"
  role = aws_iam_role.daily_workflow_state_machine.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["lambda:InvokeFunction"]
        Resource = [for task, fn in aws_lambda_function.workflow : fn.arn]
      },
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogDelivery",
          "logs:GetLogDelivery",
          "logs:UpdateLogDelivery",
          "logs:DeleteLogDelivery",
          "logs:ListLogDeliveries",
          "logs:PutResourcePolicy",
          "logs:DescribeResourcePolicies",
          "logs:DescribeLogGroups",
        ]
        Resource = ["*"]
      },
    ]
  })
}

resource "aws_sfn_state_machine" "daily_workflow" {
  name     = local.daily_workflow_name
  role_arn = aws_iam_role.daily_workflow_state_machine.arn
  type     = "STANDARD"

  definition = templatefile(
    "${path.module}/../step-functions/daily-workflow.asl.json",
    local.workflow_function_arn_placeholders,
  )

  logging_configuration {
    level                  = "ERROR"
    include_execution_data = false
    log_destination        = "${aws_cloudwatch_log_group.daily_workflow.arn}:*"
  }

  depends_on = [aws_iam_role_policy.daily_workflow_state_machine]
}

resource "aws_iam_role" "daily_workflow_scheduler" {
  name = "${local.daily_workflow_name}-scheduler-role"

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

resource "aws_iam_role_policy" "daily_workflow_scheduler" {
  name = "${local.daily_workflow_name}-scheduler-policy"
  role = aws_iam_role.daily_workflow_scheduler.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["lambda:InvokeFunction"]
        Resource = [aws_lambda_function.daily_workflow_starter.arn]
      },
    ]
  })
}

resource "aws_scheduler_schedule" "daily_workflow" {
  name                         = local.daily_workflow_name
  state                        = "ENABLED"
  schedule_expression          = local.daily_workflow_schedule
  schedule_expression_timezone = local.daily_workflow_timezone

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.daily_workflow_starter.arn
    role_arn = aws_iam_role.daily_workflow_scheduler.arn
    input    = local.daily_workflow_schedule_input

    retry_policy {
      maximum_retry_attempts       = local.daily_workflow_retry_attempts
      maximum_event_age_in_seconds = local.daily_workflow_retry_max_age_s
    }
  }

  depends_on = [aws_iam_role_policy.daily_workflow_scheduler]
}
