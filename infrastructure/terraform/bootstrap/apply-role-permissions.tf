locals {
  account_id         = data.aws_caller_identity.current.account_id
  resource_name      = "${local.name_prefix}-*"
  role_arns          = "arn:aws:iam::${local.account_id}:role/${local.resource_name}"
  policy_arns        = "arn:aws:iam::${local.account_id}:policy/${local.resource_name}"
  budget_arns        = "arn:aws:budgets::${local.account_id}:budget/${local.resource_name}"
  function_arns      = "arn:aws:lambda:${var.region}:${local.account_id}:function:${local.resource_name}"
  event_mapping_arns = "arn:aws:lambda:${var.region}:${local.account_id}:event-source-mapping:*"
  state_machine_arns = "arn:aws:states:${var.region}:${local.account_id}:stateMachine:${local.resource_name}"
  execution_arns     = "arn:aws:states:${var.region}:${local.account_id}:execution:${local.resource_name}:*"
  queue_arns         = "arn:aws:sqs:${var.region}:${local.account_id}:${local.resource_name}"
  log_group_arns     = "arn:aws:logs:${var.region}:${local.account_id}:log-group:/aws/*/${local.resource_name}*"
  alarm_arns         = "arn:aws:cloudwatch:${var.region}:${local.account_id}:alarm:${local.resource_name}"
  topic_arns         = "arn:aws:sns:${var.region}:${local.account_id}:${local.resource_name}"
  dashboard_arns     = "arn:aws:cloudwatch::${local.account_id}:dashboard/${local.resource_name}"
  schedule_arns      = "arn:aws:scheduler:${var.region}:${local.account_id}:schedule/*/${local.resource_name}"
  parameter_arns     = "arn:aws:ssm:${var.region}:${local.account_id}:parameter/${local.name_prefix}/*"

  protected_role_arns = [aws_iam_role.plan.arn, aws_iam_role.apply.arn]
}

resource "aws_iam_role_policy" "apply" {
  name = "terraform-apply"
  role = aws_iam_role.apply.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListStateBucket"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = aws_s3_bucket.state.arn
      },
      {
        Sid      = "ReadWriteStateAndLock"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.state.arn}/*"
      },
      {
        Sid    = "ManageBudgets"
        Effect = "Allow"
        Action = [
          "budgets:ViewBudget",
          "budgets:ModifyBudget",
          "budgets:DescribeBudgetActionsForBudget",
          "budgets:ListTagsForResource",
          "budgets:TagResource",
          "budgets:UntagResource",
        ]
        Resource = local.budget_arns
      },
      {
        Sid    = "ManageNamedRoles"
        Effect = "Allow"
        Action = [
          "iam:CreateRole",
          "iam:DeleteRole",
          "iam:GetRole",
          "iam:UpdateRole",
          "iam:UpdateAssumeRolePolicy",
          "iam:TagRole",
          "iam:UntagRole",
          "iam:PutRolePolicy",
          "iam:GetRolePolicy",
          "iam:DeleteRolePolicy",
          "iam:ListRolePolicies",
          "iam:ListAttachedRolePolicies",
          "iam:ListInstanceProfilesForRole",
        ]
        Resource = local.role_arns
      },
      {
        Sid      = "AttachOnlyNamedPolicies"
        Effect   = "Allow"
        Action   = ["iam:AttachRolePolicy", "iam:DetachRolePolicy"]
        Resource = local.role_arns
        Condition = {
          ArnLike = {
            "iam:PolicyARN" = local.policy_arns
          }
        }
      },
      {
        Sid    = "ManageNamedPolicies"
        Effect = "Allow"
        Action = [
          "iam:CreatePolicy",
          "iam:DeletePolicy",
          "iam:GetPolicy",
          "iam:ListPolicyVersions",
          "iam:CreatePolicyVersion",
          "iam:DeletePolicyVersion",
          "iam:GetPolicyVersion",
          "iam:TagPolicy",
          "iam:UntagPolicy",
        ]
        Resource = local.policy_arns
      },
      {
        Sid      = "PassNamedRolesToWorkloads"
        Effect   = "Allow"
        Action   = "iam:PassRole"
        Resource = local.role_arns
        Condition = {
          StringEquals = {
            "iam:PassedToService" = [
              "lambda.amazonaws.com",
              "states.amazonaws.com",
              "scheduler.amazonaws.com",
            ]
          }
        }
      },
      {
        Sid      = "ManageNamedFunctions"
        Effect   = "Allow"
        Action   = "lambda:*"
        Resource = local.function_arns
      },
      {
        Sid    = "ManageEventSourceMappingsForNamedFunctions"
        Effect = "Allow"
        Action = [
          "lambda:CreateEventSourceMapping",
          "lambda:UpdateEventSourceMapping",
          "lambda:DeleteEventSourceMapping",
        ]
        Resource = local.event_mapping_arns
        Condition = {
          ArnLike = { "lambda:FunctionArn" = [local.function_arns] }
        }
      },
      {
        Sid    = "ReadAndTagEventSourceMappings"
        Effect = "Allow"
        Action = [
          "lambda:GetEventSourceMapping",
          "lambda:ListTags",
          "lambda:TagResource",
          "lambda:UntagResource",
        ]
        Resource = local.event_mapping_arns
      },
      {
        Sid      = "ManageNamedStateMachines"
        Effect   = "Allow"
        Action   = "states:*"
        Resource = [local.state_machine_arns, local.execution_arns]
      },
      {
        Sid      = "ManageNamedQueues"
        Effect   = "Allow"
        Action   = "sqs:*"
        Resource = local.queue_arns
      },
      {
        Sid      = "ManageNamedLogGroups"
        Effect   = "Allow"
        Action   = "logs:*"
        Resource = [local.log_group_arns, "${local.log_group_arns}:*"]
      },
      {
        Sid    = "LogDeliveryForStateMachines"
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
        Resource = "*"
      },
      {
        Sid      = "ValidateStateMachineDefinitions"
        Effect   = "Allow"
        Action   = "states:ValidateStateMachineDefinition"
        Resource = "*"
      },
      {
        Sid      = "ManageNamedAlarms"
        Effect   = "Allow"
        Action   = "cloudwatch:*"
        Resource = local.alarm_arns
      },
      {
        Sid    = "ManageNamedDashboards"
        Effect = "Allow"
        Action = [
          "cloudwatch:PutDashboard",
          "cloudwatch:GetDashboard",
          "cloudwatch:DeleteDashboards",
        ]
        Resource = local.dashboard_arns
      },
      {
        Sid    = "ManageNamedTopics"
        Effect = "Allow"
        Action = [
          "sns:CreateTopic",
          "sns:DeleteTopic",
          "sns:GetTopicAttributes",
          "sns:SetTopicAttributes",
          "sns:Subscribe",
          "sns:Unsubscribe",
          "sns:GetSubscriptionAttributes",
          "sns:SetSubscriptionAttributes",
          "sns:ListSubscriptionsByTopic",
          "sns:ListTagsForResource",
          "sns:TagResource",
          "sns:UntagResource",
        ]
        Resource = local.topic_arns
      },
      {
        Sid      = "ManageNamedSchedules"
        Effect   = "Allow"
        Action   = "scheduler:*"
        Resource = local.schedule_arns
      },
      {
        Sid      = "ManageNamedParameters"
        Effect   = "Allow"
        Action   = "ssm:*"
        Resource = local.parameter_arns
      },
      {
        Sid    = "ListAndDescribeForRefresh"
        Effect = "Allow"
        Action = [
          "lambda:ListFunctions",
          "lambda:GetEventSourceMapping",
          "sqs:ListQueues",
          "logs:DescribeLogGroups",
          "cloudwatch:DescribeAlarms",
          "cloudwatch:ListDashboards",
          "logs:DescribeMetricFilters",
          "sns:ListTopics",
          "ssm:DescribeParameters",
          "states:ListStateMachines",
          "scheduler:ListSchedules",
          "iam:ListRoles",
          "iam:ListPolicies",
        ]
        Resource = "*"
      },
      {
        Sid    = "ProtectBootstrapResources"
        Effect = "Deny"
        Action = [
          "iam:DeleteRole",
          "iam:UpdateRole",
          "iam:UpdateAssumeRolePolicy",
          "iam:PutRolePolicy",
          "iam:DeleteRolePolicy",
          "iam:AttachRolePolicy",
          "iam:DetachRolePolicy",
          "iam:TagRole",
          "iam:UntagRole",
        ]
        Resource = local.protected_role_arns
      },
      {
        Sid      = "ProtectGitHubIdentityProvider"
        Effect   = "Deny"
        Action   = "iam:*"
        Resource = aws_iam_openid_connect_provider.github.arn
      }
    ]
  })
}
