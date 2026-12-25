data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id

  titan_embedding_model_arn      = "arn:aws:bedrock:${var.region}::foundation-model/amazon.titan-embed-text-v2:0"
  worker_log_retention_days      = 14
  matching_batch_size            = 5
  matching_queue_max_concurrency = 5
  notification_batch_size        = 5
  notification_max_concurrency   = 2
  search_run_ranking_functions   = toset(["matching", "run-scheduled-search"])
  search_run_ranking_environment = { MATCHING_SCORING_METHOD = var.matching_scoring_method }

  workers = {
    ingestion = {
      timeout_seconds      = 900
      memory_mb            = 512
      reserved_concurrency = 1
      uses_bedrock         = false
    }
    embedding = {
      timeout_seconds      = 900
      memory_mb            = 512
      reserved_concurrency = 1
      uses_bedrock         = true
    }
    matching = {
      timeout_seconds      = 120
      memory_mb            = 512
      reserved_concurrency = 5
      uses_bedrock         = true
    }
    notification = {
      timeout_seconds      = 60
      memory_mb            = 256
      reserved_concurrency = 2
      uses_bedrock         = false
    }
    retention = {
      timeout_seconds      = 120
      memory_mb            = 256
      reserved_concurrency = 1
      uses_bedrock         = false
    }
  }

  worker_queue_arns = {
    matching     = aws_sqs_queue.search_run_requests.arn
    notification = aws_sqs_queue.notifications.arn
  }

  worker_function_names = {
    for worker, settings in local.workers : worker => "${local.name_prefix}-${worker}"
  }

  worker_policy_statements = {
    for worker, settings in local.workers : worker => concat(
      [
        {
          Effect   = "Allow"
          Action   = ["ssm:GetParameters"]
          Resource = ["arn:aws:ssm:${var.region}:${local.account_id}:parameter/buzzscout/${var.environment}/${worker}/*"]
        },
        {
          Effect   = "Allow"
          Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
          Resource = ["arn:aws:logs:${var.region}:${local.account_id}:log-group:/aws/lambda/${local.worker_function_names[worker]}:*"]
        },
      ],
      settings.uses_bedrock ? [
        {
          Effect   = "Allow"
          Action   = ["bedrock:InvokeModel"]
          Resource = [local.titan_embedding_model_arn]
        },
      ] : [],
      contains(keys(local.worker_queue_arns), worker) ? [
        {
          Effect   = "Allow"
          Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
          Resource = [local.worker_queue_arns[worker]]
        },
      ] : [],
    )
  }
}

resource "aws_cloudwatch_log_group" "worker" {
  for_each = local.workers

  name              = "/aws/lambda/${local.worker_function_names[each.key]}"
  retention_in_days = local.worker_log_retention_days
}

resource "aws_iam_role" "worker" {
  for_each = local.workers

  name = "${local.worker_function_names[each.key]}-role"

  assume_role_policy = jsonencode({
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

resource "aws_iam_role_policy" "worker" {
  for_each = local.workers

  name = "${local.worker_function_names[each.key]}-policy"
  role = aws_iam_role.worker[each.key].name

  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = local.worker_policy_statements[each.key]
  })
}

resource "aws_lambda_function" "worker" {
  for_each = local.workers

  function_name = local.worker_function_names[each.key]
  role          = aws_iam_role.worker[each.key].arn
  runtime       = "nodejs24.x"
  architectures = ["arm64"]
  handler       = "index.handler"
  timeout       = each.value.timeout_seconds
  memory_size   = each.value.memory_mb

  filename         = try(var.worker_packages[each.key].filename, "${path.root}/../../dist/workers/${each.key}.zip")
  source_code_hash = try(var.worker_packages[each.key].source_code_hash, null)

  reserved_concurrent_executions = var.reserve_worker_concurrency ? each.value.reserved_concurrency : null

  environment {
    variables = merge(
      { SSM_PARAMETER_PREFIX = "/buzzscout/${var.environment}/${each.key}" },
      contains(local.search_run_ranking_functions, each.key) ? local.search_run_ranking_environment : {},
    )
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.worker[each.key].name
  }

  depends_on = [aws_iam_role_policy.worker]
}

resource "aws_lambda_event_source_mapping" "matching" {
  event_source_arn        = aws_sqs_queue.search_run_requests.arn
  function_name           = aws_lambda_function.worker["matching"].arn
  batch_size              = local.matching_batch_size
  function_response_types = ["ReportBatchItemFailures"]

  scaling_config {
    maximum_concurrency = local.matching_queue_max_concurrency
  }
}

resource "aws_lambda_event_source_mapping" "notification" {
  event_source_arn        = aws_sqs_queue.notifications.arn
  function_name           = aws_lambda_function.worker["notification"].arn
  batch_size              = local.notification_batch_size
  function_response_types = ["ReportBatchItemFailures"]

  scaling_config {
    maximum_concurrency = local.notification_max_concurrency
  }
}
