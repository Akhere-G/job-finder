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

variables {
  budget_alert_emails = ["alerts@example.com"]
}

run "alarms_notify_the_owner_through_one_topic_with_email_subscriptions" {
  command = plan

  assert {
    condition     = aws_sns_topic.alarms.name == "buzzscout-production-alarms"
    error_message = "Alarms must publish to <name_prefix>-alarms."
  }

  assert {
    condition     = length(aws_sns_topic_subscription.alarm_email) == 1
    error_message = "Each alert address must subscribe to the alarm topic."
  }

  assert {
    condition     = aws_sns_topic_subscription.alarm_email[0].protocol == "email"
    error_message = "Alarm subscriptions must be email."
  }
}

run "log_metrics_come_from_the_worker_log_groups_in_one_namespace" {
  command = plan

  assert {
    condition = toset(keys(aws_cloudwatch_log_metric_filter.pipeline)) == toset([
      "boards_refreshed",
      "boards_failed",
      "boards_lease_lost",
      "jobs_embedded",
      "embedding_failures",
      "search_runs_complete",
      "search_runs_failed",
      "search_runs_superseded",
      "major_provider_outage",
    ])
    error_message = "The metric filters must cover board results, embedding, runs per status and major outages."
  }

  assert {
    condition = alltrue([
      for key, filter in aws_cloudwatch_log_metric_filter.pipeline :
      filter.metric_transformation[0].namespace == "BuzzScout/Pipeline"
    ])
    error_message = "Every pipeline metric must use the BuzzScout/Pipeline namespace."
  }

  assert {
    condition = alltrue([
      for key, filter in aws_cloudwatch_log_metric_filter.pipeline :
      startswith(filter.pattern, "{ $.message.event = ")
    ])
    error_message = "Every filter must match the structured event field."
  }

  assert {
    condition = (
      aws_cloudwatch_log_metric_filter.pipeline["boards_refreshed"].log_group_name == "/aws/lambda/buzzscout-production-ingestion" &&
      aws_cloudwatch_log_metric_filter.pipeline["jobs_embedded"].log_group_name == "/aws/lambda/buzzscout-production-embedding" &&
      aws_cloudwatch_log_metric_filter.pipeline["search_runs_complete"].log_group_name == "/aws/lambda/buzzscout-production-matching" &&
      aws_cloudwatch_log_metric_filter.pipeline["major_provider_outage"].log_group_name == "/aws/lambda/buzzscout-production-ingestion"
    )
    error_message = "Each filter must read the log group of the worker that writes the event."
  }

  assert {
    condition = (
      aws_cloudwatch_log_metric_filter.pipeline["boards_refreshed"].metric_transformation[0].value == "$.message.refreshed" &&
      aws_cloudwatch_log_metric_filter.pipeline["jobs_embedded"].metric_transformation[0].value == "$.message.embedded" &&
      aws_cloudwatch_log_metric_filter.pipeline["search_runs_failed"].metric_transformation[0].value == "1"
    )
    error_message = "Count metrics must read the logged number and event metrics must count one per line."
  }

  assert {
    condition = (
      strcontains(aws_cloudwatch_log_metric_filter.pipeline["search_runs_complete"].pattern, "\"complete\"") &&
      strcontains(aws_cloudwatch_log_metric_filter.pipeline["search_runs_failed"].pattern, "\"failed\"") &&
      strcontains(aws_cloudwatch_log_metric_filter.pipeline["search_runs_superseded"].pattern, "\"superseded\"")
    )
    error_message = "Run metrics must filter on the run status."
  }
}

run "every_alarm_has_a_runbook_link_and_notifies_the_topic" {
  command = plan

  variables {
    runbook_base_url        = "https://runbooks.example.test/08-deployment"
    state_machine_arn       = "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily"
    dead_letter_queue_names = ["buzzscout-production-matching-dlq", "buzzscout-production-digest-dlq"]
    workflow_log_group_name = "/aws/lambda/buzzscout-production-workflow"
  }

  assert {
    condition = toset(keys(aws_cloudwatch_metric_alarm.pipeline)) == toset([
      "workflow-failed",
      "workflow-timed-out",
      "dlq-buzzscout-production-matching-dlq",
      "dlq-buzzscout-production-digest-dlq",
      "major-provider-outage",
      "history-budget",
    ])
    error_message = "The alarms must be failed or timed-out workflow, one per DLQ, major outage and history budget."
  }

  assert {
    condition = alltrue([
      for key, alarm in aws_cloudwatch_metric_alarm.pipeline :
      startswith(alarm.alarm_description, "Runbook: https://runbooks.example.test/08-deployment#")
    ])
    error_message = "Every alarm description must start with a runbook link."
  }

  assert {
    condition = alltrue([
      for key, alarm in aws_cloudwatch_metric_alarm.pipeline :
      strcontains(alarm.alarm_description, "#operations-and-recovery") || strcontains(alarm.alarm_description, "#monitoring-and-budget")
    ])
    error_message = "Runbook links must point at the operations or monitoring section of spec 08."
  }

  assert {
    condition = alltrue([
      for key, alarm in aws_cloudwatch_metric_alarm.pipeline :
      length(alarm.alarm_actions) == 1 && alarm.treat_missing_data == "notBreaching"
    ])
    error_message = "Every alarm must notify one topic and treat missing data as healthy."
  }

  assert {
    condition     = strcontains(aws_cloudwatch_metric_alarm.pipeline["history-budget"].alarm_description, "#monitoring-and-budget")
    error_message = "The history budget alarm must link to the monitoring and budget section."
  }
}

run "alarms_watch_the_right_metrics_at_the_right_thresholds" {
  command = plan

  variables {
    state_machine_arn       = "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily"
    dead_letter_queue_names = ["buzzscout-production-matching-dlq"]
    workflow_log_group_name = "/aws/lambda/buzzscout-production-workflow"
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["workflow-failed"].namespace == "AWS/States" &&
      aws_cloudwatch_metric_alarm.pipeline["workflow-failed"].metric_name == "ExecutionsFailed" &&
      aws_cloudwatch_metric_alarm.pipeline["workflow-timed-out"].metric_name == "ExecutionsTimedOut" &&
      aws_cloudwatch_metric_alarm.pipeline["workflow-failed"].dimensions["StateMachineArn"] == var.state_machine_arn &&
      aws_cloudwatch_metric_alarm.pipeline["workflow-failed"].threshold == 1
    )
    error_message = "Workflow alarms must fire on one failed or timed-out execution of the state machine."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-matching-dlq"].namespace == "AWS/SQS" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-matching-dlq"].metric_name == "ApproximateNumberOfMessagesVisible" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-matching-dlq"].comparison_operator == "GreaterThanThreshold" &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-matching-dlq"].threshold == 0 &&
      aws_cloudwatch_metric_alarm.pipeline["dlq-buzzscout-production-matching-dlq"].dimensions["QueueName"] == "buzzscout-production-matching-dlq"
    )
    error_message = "A dead-letter queue alarm must fire as soon as the queue is not empty."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["major-provider-outage"].namespace == "BuzzScout/Pipeline" &&
      aws_cloudwatch_metric_alarm.pipeline["major-provider-outage"].metric_name == "MajorProviderOutage" &&
      aws_cloudwatch_metric_alarm.pipeline["major-provider-outage"].threshold == 1
    )
    error_message = "The outage alarm must fire on one major outage event."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.pipeline["history-budget"].namespace == "BuzzScout/Pipeline" &&
      aws_cloudwatch_metric_alarm.pipeline["history-budget"].metric_name == "HistoryEventsEstimate" &&
      aws_cloudwatch_metric_alarm.pipeline["history-budget"].threshold == 17500 &&
      aws_cloudwatch_metric_alarm.pipeline["history-budget"].statistic == "Maximum"
    )
    error_message = "The history alarm must fire at 70 percent of the 25,000 event limit."
  }

  assert {
    condition     = aws_cloudwatch_log_metric_filter.pipeline["history_events_estimate"].log_group_name == var.workflow_log_group_name
    error_message = "The history metric must be read from the workflow log group."
  }
}

run "without_a_workflow_or_queues_only_the_outage_alarm_exists" {
  command = plan

  assert {
    condition     = toset(keys(aws_cloudwatch_metric_alarm.pipeline)) == toset(["major-provider-outage"])
    error_message = "Alarms for resources that do not exist yet must not be created."
  }

  assert {
    condition     = !contains(keys(aws_cloudwatch_log_metric_filter.pipeline), "history_events_estimate")
    error_message = "The history metric filter needs a workflow log group."
  }
}

run "the_dashboard_shows_refresh_embedding_runs_and_queue_depth" {
  command = plan

  variables {
    dead_letter_queue_names = ["buzzscout-production-matching-dlq"]
  }

  assert {
    condition     = aws_cloudwatch_dashboard.pipeline.dashboard_name == "buzzscout-production-pipeline"
    error_message = "The dashboard must be named <name_prefix>-pipeline."
  }

  assert {
    condition = alltrue([
      for title in ["Board refresh results", "Embedding progress", "Search runs by status", "Dead-letter queue depth"] :
      contains([for widget in jsondecode(aws_cloudwatch_dashboard.pipeline.dashboard_body).widgets : widget.properties.title], title)
    ])
    error_message = "The dashboard must chart board refresh results, embedding progress, runs per status and DLQ depth."
  }
}

run "the_dashboard_has_no_queue_chart_without_queues" {
  command = plan

  assert {
    condition = !contains(
      [for widget in jsondecode(aws_cloudwatch_dashboard.pipeline.dashboard_body).widgets : widget.properties.title],
      "Dead-letter queue depth"
    )
    error_message = "Without dead-letter queues the dashboard must not chart them."
  }
}

run "the_runbook_url_must_be_https" {
  command = plan

  variables {
    runbook_base_url = "docs/implementation/08_Deployment_and_CICD_Plan.md"
  }

  expect_failures = [var.runbook_base_url]
}
