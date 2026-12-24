locals {
  pipeline_namespace = "BuzzScout/Pipeline"

  history_event_limit    = 25000
  history_alarm_fraction = 0.7
  alarm_period_seconds   = 300
  dashboard_period_secs  = 86400
  dashboard_widget_width = 12
  dashboard_widget_high  = 6

  runbook_recovery = "operations-and-recovery"

  dead_letter_queue_names = concat(
    [
      aws_sqs_queue.search_run_requests_dead_letter.name,
      aws_sqs_queue.notifications_dead_letter.name,
    ],
    var.dead_letter_queue_names,
  )
  runbook_budget = "monitoring-and-budget"

  worker_log_groups = {
    for worker, group in aws_cloudwatch_log_group.worker : worker => group.name
  }

  workflow_log_groups = {
    for task, group in aws_cloudwatch_log_group.workflow : task => group.name
  }

  workflow_state_machine_arn = var.state_machine_arn == "" ? aws_sfn_state_machine.daily_workflow.arn : var.state_machine_arn
  history_log_group_name     = var.workflow_log_group_name == "" ? local.workflow_log_groups["summarise-daily-run"] : var.workflow_log_group_name

  pipeline_metric_filters = merge(
    {
      boards_refreshed = {
        log_group   = local.worker_log_groups["ingestion"]
        pattern     = "{ $.message.event = \"ingestion_completed\" }"
        metric_name = "BoardsRefreshed"
        value       = "$.message.refreshed"
      }
      boards_failed = {
        log_group   = local.worker_log_groups["ingestion"]
        pattern     = "{ $.message.event = \"ingestion_completed\" }"
        metric_name = "BoardsFailed"
        value       = "$.message.failed"
      }
      boards_lease_lost = {
        log_group   = local.worker_log_groups["ingestion"]
        pattern     = "{ $.message.event = \"ingestion_completed\" }"
        metric_name = "BoardsLeaseLost"
        value       = "$.message.lease_lost"
      }
      jobs_embedded = {
        log_group   = local.worker_log_groups["embedding"]
        pattern     = "{ $.message.event = \"embedding_completed\" }"
        metric_name = "JobsEmbedded"
        value       = "$.message.embedded"
      }
      embedding_failures = {
        log_group   = local.worker_log_groups["embedding"]
        pattern     = "{ $.message.event = \"embedding_failed\" }"
        metric_name = "EmbeddingFailures"
        value       = "1"
      }
      search_runs_complete = {
        log_group   = local.worker_log_groups["matching"]
        pattern     = "{ $.message.event = \"matching_run_finished\" && $.message.status = \"complete\" }"
        metric_name = "SearchRunsComplete"
        value       = "1"
      }
      search_runs_failed = {
        log_group   = local.worker_log_groups["matching"]
        pattern     = "{ $.message.event = \"matching_run_finished\" && $.message.status = \"failed\" }"
        metric_name = "SearchRunsFailed"
        value       = "1"
      }
      search_runs_superseded = {
        log_group   = local.worker_log_groups["matching"]
        pattern     = "{ $.message.event = \"matching_run_finished\" && $.message.status = \"superseded\" }"
        metric_name = "SearchRunsSuperseded"
        value       = "1"
      }
      major_provider_outage = {
        log_group   = local.workflow_log_groups["evaluate-ingestion"]
        pattern     = "{ $.message.event = \"major_outage\" }"
        metric_name = "MajorProviderOutage"
        value       = "1"
      }
      history_events_estimate = {
        log_group   = local.history_log_group_name
        pattern     = "{ $.message.event = \"daily_run_summary\" }"
        metric_name = "HistoryEventsEstimate"
        value       = "$.message.historyEventsEstimate"
      }
    },
  )

  pipeline_alarms = merge(
    {
      "workflow-failed" = {
        namespace   = "AWS/States"
        metric_name = "ExecutionsFailed"
        statistic   = "Sum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = 1
        dimensions  = { StateMachineArn = local.workflow_state_machine_arn }
        anchor      = local.runbook_recovery
        summary     = "A daily workflow execution failed."
      }
      "workflow-timed-out" = {
        namespace   = "AWS/States"
        metric_name = "ExecutionsTimedOut"
        statistic   = "Sum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = 1
        dimensions  = { StateMachineArn = local.workflow_state_machine_arn }
        anchor      = local.runbook_recovery
        summary     = "A daily workflow execution timed out."
      }
    },
    {
      for queue in local.dead_letter_queue_names : "dlq-${queue}" => {
        namespace   = "AWS/SQS"
        metric_name = "ApproximateNumberOfMessagesVisible"
        statistic   = "Maximum"
        comparison  = "GreaterThanThreshold"
        threshold   = 0
        dimensions  = { QueueName = queue }
        anchor      = local.runbook_recovery
        summary     = "Dead-letter queue ${queue} is not empty."
      }
    },
    {
      "major-provider-outage" = {
        namespace   = local.pipeline_namespace
        metric_name = "MajorProviderOutage"
        statistic   = "Sum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = 1
        dimensions  = {}
        anchor      = local.runbook_recovery
        summary     = "At least half of the claimed boards failed to refresh."
      }
    },
    {
      "workflow-starter-errors" = {
        namespace   = "AWS/Lambda"
        metric_name = "Errors"
        statistic   = "Sum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = 1
        dimensions  = { FunctionName = aws_lambda_function.daily_workflow_starter.function_name }
        anchor      = local.runbook_recovery
        summary     = "The daily workflow starter failed, so today's workflow may not have started."
      }
      "retention-errors" = {
        namespace   = "AWS/Lambda"
        metric_name = "Errors"
        statistic   = "Sum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = 1
        dimensions  = { FunctionName = aws_lambda_function.worker["retention"].function_name }
        anchor      = local.runbook_recovery
        summary     = "The daily retention clean-up failed, so old data was not removed today."
      }
      "history-budget" = {
        namespace   = local.pipeline_namespace
        metric_name = "HistoryEventsEstimate"
        statistic   = "Maximum"
        comparison  = "GreaterThanOrEqualToThreshold"
        threshold   = local.history_event_limit * local.history_alarm_fraction
        dimensions  = {}
        anchor      = local.runbook_budget
        summary     = "The daily workflow is using 70 percent of its 25,000 event history budget."
      }
    },
  )

  dashboard_widgets = concat(
    [
      {
        title   = "Board refresh results"
        stat    = "Sum"
        metrics = [for name in ["BoardsRefreshed", "BoardsFailed", "BoardsLeaseLost"] : [local.pipeline_namespace, name]]
      },
      {
        title   = "Embedding progress"
        stat    = "Sum"
        metrics = [for name in ["JobsEmbedded", "EmbeddingFailures"] : [local.pipeline_namespace, name]]
      },
      {
        title   = "Search runs by status"
        stat    = "Sum"
        metrics = [for name in ["SearchRunsComplete", "SearchRunsFailed", "SearchRunsSuperseded"] : [local.pipeline_namespace, name]]
      },
    ],
    [
      {
        title   = "Dead-letter queue depth"
        stat    = "Maximum"
        metrics = [for queue in local.dead_letter_queue_names : ["AWS/SQS", "ApproximateNumberOfMessagesVisible", "QueueName", queue]]
      },
    ],
  )
}

resource "aws_sns_topic" "alarms" {
  name = "${local.name_prefix}-alarms"
}

resource "aws_sns_topic_subscription" "alarm_email" {
  count = nonsensitive(length(var.budget_alert_emails))

  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.budget_alert_emails[count.index]
}

resource "aws_cloudwatch_log_metric_filter" "pipeline" {
  for_each = local.pipeline_metric_filters

  name           = "${local.name_prefix}-${each.key}"
  log_group_name = each.value.log_group
  pattern        = each.value.pattern

  metric_transformation {
    name      = each.value.metric_name
    namespace = local.pipeline_namespace
    value     = each.value.value
  }
}

resource "aws_cloudwatch_metric_alarm" "pipeline" {
  for_each = local.pipeline_alarms

  alarm_name          = "${local.name_prefix}-${each.key}"
  alarm_description   = "Runbook: ${var.runbook_base_url}#${each.value.anchor}. ${each.value.summary}"
  namespace           = each.value.namespace
  metric_name         = each.value.metric_name
  statistic           = each.value.statistic
  comparison_operator = each.value.comparison
  threshold           = each.value.threshold
  dimensions          = each.value.dimensions
  period              = local.alarm_period_seconds
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]

  depends_on = [aws_cloudwatch_log_metric_filter.pipeline]
}

resource "aws_cloudwatch_dashboard" "pipeline" {
  dashboard_name = "${local.name_prefix}-pipeline"

  dashboard_body = jsonencode({
    widgets = [
      for index, widget in local.dashboard_widgets : {
        type   = "metric"
        x      = (index % 2) * local.dashboard_widget_width
        y      = floor(index / 2) * local.dashboard_widget_high
        width  = local.dashboard_widget_width
        height = local.dashboard_widget_high
        properties = {
          title   = widget.title
          region  = var.region
          view    = "timeSeries"
          stat    = widget.stat
          period  = local.dashboard_period_secs
          metrics = widget.metrics
        }
      }
    ]
  })
}
