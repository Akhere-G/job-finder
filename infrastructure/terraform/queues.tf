locals {
  queue_max_receive_count            = 5
  queue_visibility_timeout_factor    = 6
  dead_letter_retention_seconds      = 1209600
  search_run_requests_retention_secs = 86400
  notifications_retention_secs       = 86400
}

resource "aws_sqs_queue" "search_run_requests_dead_letter" {
  name                      = "${local.name_prefix}-search-run-requests-dlq"
  sqs_managed_sse_enabled   = true
  message_retention_seconds = local.dead_letter_retention_seconds
}

resource "aws_sqs_queue" "search_run_requests" {
  name                       = "${local.name_prefix}-search-run-requests"
  sqs_managed_sse_enabled    = true
  message_retention_seconds  = local.search_run_requests_retention_secs
  visibility_timeout_seconds = local.queue_visibility_timeout_factor * local.workers["matching"].timeout_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.search_run_requests_dead_letter.arn
    maxReceiveCount     = local.queue_max_receive_count
  })
}

resource "aws_sqs_queue_redrive_allow_policy" "search_run_requests_dead_letter" {
  queue_url = aws_sqs_queue.search_run_requests_dead_letter.id

  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.search_run_requests.arn]
  })
}

resource "aws_sqs_queue" "notifications_dead_letter" {
  name                      = "${local.name_prefix}-notifications-dlq"
  sqs_managed_sse_enabled   = true
  message_retention_seconds = local.dead_letter_retention_seconds
}

resource "aws_sqs_queue" "notifications" {
  name                       = "${local.name_prefix}-notifications"
  sqs_managed_sse_enabled    = true
  message_retention_seconds  = local.notifications_retention_secs
  visibility_timeout_seconds = local.queue_visibility_timeout_factor * local.workers["notification"].timeout_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.notifications_dead_letter.arn
    maxReceiveCount     = local.queue_max_receive_count
  })
}

resource "aws_sqs_queue_redrive_allow_policy" "notifications_dead_letter" {
  queue_url = aws_sqs_queue.notifications_dead_letter.id

  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.notifications.arn]
  })
}
