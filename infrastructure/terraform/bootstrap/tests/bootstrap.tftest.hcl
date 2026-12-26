mock_provider "aws" {
  override_resource {
    target          = aws_iam_openid_connect_provider.github
    override_during = plan
    values = {
      arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
    }
  }

  override_resource {
    target          = aws_iam_role.plan
    override_during = plan
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-terraform-plan"
    }
  }

  override_resource {
    target          = aws_iam_role.apply
    override_during = plan
    values = {
      arn = "arn:aws:iam::123456789012:role/buzzscout-production-terraform-apply"
    }
  }

  override_resource {
    target          = aws_s3_bucket.state
    override_during = plan
    values = {
      arn = "arn:aws:s3:::buzzscout-production-tfstate-123456789012"
    }
  }
}

variables {
  state_bucket_name = "buzzscout-production-tfstate-123456789012"
}

run "state_bucket_is_versioned_encrypted_private_and_tls_only" {
  command = plan

  assert {
    condition     = aws_s3_bucket.state.bucket == var.state_bucket_name
    error_message = "The state bucket must be named by state_bucket_name."
  }

  assert {
    condition     = length(aws_s3_bucket_versioning.state.versioning_configuration) == 1 && alltrue([for v in aws_s3_bucket_versioning.state.versioning_configuration : v.status == "Enabled"])
    error_message = "The state bucket must keep object versions."
  }

  assert {
    condition     = length(aws_s3_bucket_server_side_encryption_configuration.state.rule) >= 1 && alltrue([for r in aws_s3_bucket_server_side_encryption_configuration.state.rule : alltrue([for d in r.apply_server_side_encryption_by_default : contains(["AES256", "aws:kms"], d.sse_algorithm)])])
    error_message = "The state bucket must encrypt objects at rest."
  }

  assert {
    condition = alltrue([
      aws_s3_bucket_public_access_block.state.block_public_acls,
      aws_s3_bucket_public_access_block.state.block_public_policy,
      aws_s3_bucket_public_access_block.state.ignore_public_acls,
      aws_s3_bucket_public_access_block.state.restrict_public_buckets,
    ])
    error_message = "The state bucket must block all public access."
  }

  assert {
    condition     = anytrue([for s in jsondecode(aws_s3_bucket_policy.state.policy).Statement : s.Effect == "Deny" && s.Condition.Bool["aws:SecureTransport"] == "false"])
    error_message = "The state bucket policy must deny requests that do not use TLS."
  }
}

run "github_oidc_provider_trusts_only_the_sts_audience" {
  command = plan

  assert {
    condition     = aws_iam_openid_connect_provider.github.url == "https://token.actions.githubusercontent.com"
    error_message = "The identity provider must be the GitHub Actions token issuer."
  }

  assert {
    condition     = contains(aws_iam_openid_connect_provider.github.client_id_list, "sts.amazonaws.com")
    error_message = "The identity provider audience must be sts.amazonaws.com."
  }
}

run "plan_role_trusts_only_pull_requests_of_the_repository" {
  command = plan

  assert {
    condition     = length(jsondecode(aws_iam_role.plan.assume_role_policy).Statement) == 1
    error_message = "The plan role must have exactly one trust statement."
  }

  assert {
    condition     = jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Effect == "Allow" && jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Action == "sts:AssumeRoleWithWebIdentity"
    error_message = "The plan role must be assumed only through web identity."
  }

  assert {
    condition     = jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:Akhere-G@43610712/job-finder@1467976951:pull_request"
    error_message = "The plan role subject must be exactly the repository's pull request subject."
  }

  assert {
    condition     = jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com"
    error_message = "The plan role audience must be sts.amazonaws.com."
  }

  assert {
    condition     = !contains(keys(jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Condition), "StringLike") && !strcontains(aws_iam_role.plan.assume_role_policy, "*")
    error_message = "The plan role trust must not use wildcard subjects."
  }

  assert {
    condition     = startswith(aws_iam_role.plan.name, "buzzscout-production-")
    error_message = "The plan role name must start with the naming prefix."
  }
}

run "apply_role_trusts_only_the_main_branch_of_the_repository" {
  command = plan

  assert {
    condition     = length(jsondecode(aws_iam_role.apply.assume_role_policy).Statement) == 1
    error_message = "The apply role must have exactly one trust statement."
  }

  assert {
    condition     = jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Effect == "Allow" && jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Action == "sts:AssumeRoleWithWebIdentity"
    error_message = "The apply role must be assumed only through web identity."
  }

  assert {
    condition     = jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:Akhere-G@43610712/job-finder@1467976951:ref:refs/heads/main"
    error_message = "The apply role subject must be exactly the main branch of the repository."
  }

  assert {
    condition     = jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com"
    error_message = "The apply role audience must be sts.amazonaws.com."
  }

  assert {
    condition     = !contains(keys(jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Condition), "StringLike") && !strcontains(aws_iam_role.apply.assume_role_policy, "*")
    error_message = "The apply role trust must not use wildcard subjects."
  }

  assert {
    condition     = startswith(aws_iam_role.apply.name, "buzzscout-production-") && aws_iam_role.apply.name != aws_iam_role.plan.name
    error_message = "The apply role name must start with the naming prefix and differ from the plan role."
  }
}

run "trust_follows_the_github_subject_prefix_variable" {
  command = plan

  variables {
    github_subject_prefix = "repo:example-owner@11/example-repo@22"
  }

  assert {
    condition     = jsondecode(aws_iam_role.plan.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:example-owner@11/example-repo@22:pull_request"
    error_message = "The plan role subject must be built from github_subject_prefix."
  }

  assert {
    condition     = jsondecode(aws_iam_role.apply.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:example-owner@11/example-repo@22:ref:refs/heads/main"
    error_message = "The apply role subject must be built from github_subject_prefix."
  }
}

run "apply_role_policy_is_scoped_and_protects_the_bootstrap_resources" {
  command = plan

  assert {
    condition = anytrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect == "Deny" && contains(flatten([s.Resource]), aws_iam_role.plan.arn) && contains(flatten([s.Resource]), aws_iam_role.apply.arn)
    ])
    error_message = "A Deny statement must cover both bootstrap role ARNs."
  }

  assert {
    condition = anytrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect == "Deny" && contains(flatten([s.Resource]), aws_iam_openid_connect_provider.github.arn)
    ])
    error_message = "A Deny statement must cover the GitHub identity provider."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || !anytrue([
        for a in flatten([s.Action]) : a == "*" || a == "iam:*"
      ])
    ])
    error_message = "No Allow statement may grant every action or every IAM action."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || contains(["LogDeliveryForStateMachines", "ValidateStateMachineDefinitions"], s.Sid) || !contains(flatten([s.Resource]), "*") || alltrue([
        for a in flatten([s.Action]) : can(regex("^[a-z0-9-]+:(List|Describe|Get)", a))
      ])
    ])
    error_message = "Statements on every resource may only list, describe or get, except the log delivery and state machine validation statements."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || !anytrue([
        for a in flatten([s.Action]) : a == "iam:AttachRolePolicy" || a == "iam:DetachRolePolicy"
      ]) || contains(keys(s.Condition.ArnLike), "iam:PolicyARN")
    ])
    error_message = "Attaching or detaching role policies must be limited by an iam:PolicyARN condition."
  }
}

run "apply_role_can_manage_the_alarm_topic_and_dashboard_but_only_by_name" {
  command = plan

  assert {
    condition = anytrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect == "Allow" && contains(flatten([s.Action]), "sns:CreateTopic") &&
      length(flatten([s.Resource])) == 1 && can(regex("^arn:aws:sns:eu-west-2:[^:]+:buzzscout-production-\\*$", flatten([s.Resource])[0]))
    ])
    error_message = "The apply role must manage SNS topics named after the project and nothing else."
  }

  assert {
    condition = anytrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect == "Allow" && contains(flatten([s.Action]), "cloudwatch:PutDashboard") &&
      length(flatten([s.Resource])) == 1 && can(regex("^arn:aws:cloudwatch::[^:]+:dashboard/buzzscout-production-\\*$", flatten([s.Resource])[0]))
    ])
    error_message = "The apply role must manage dashboards named after the project and nothing else."
  }

  assert {
    condition = alltrue([
      for action in ["sns:ListTopics", "cloudwatch:ListDashboards", "logs:DescribeMetricFilters"] :
      anytrue([
        for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
        s.Effect == "Allow" && contains(flatten([s.Action]), action)
      ])
    ])
    error_message = "Terraform's refresh needs to list topics and dashboards and describe metric filters."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || !anytrue([
        for a in flatten([s.Action]) : a == "sns:*" || a == "cloudwatch:*" && contains(flatten([s.Resource]), "*")
      ])
    ])
    error_message = "No statement may grant every SNS action, or every CloudWatch action on every resource."
  }
}

run "apply_role_can_set_up_log_delivery_for_state_machines_on_every_resource" {
  command = plan

  assert {
    condition = length([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement : s
      if s.Sid == "LogDeliveryForStateMachines"
    ]) == 1
    error_message = "The apply role policy must have exactly one LogDeliveryForStateMachines statement."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Sid != "LogDeliveryForStateMachines" || (
        s.Effect == "Allow" &&
        flatten([s.Resource]) == ["*"] &&
        length(flatten([s.Action])) == 8 &&
        toset(flatten([s.Action])) == toset([
          "logs:CreateLogDelivery",
          "logs:GetLogDelivery",
          "logs:UpdateLogDelivery",
          "logs:DeleteLogDelivery",
          "logs:ListLogDeliveries",
          "logs:PutResourcePolicy",
          "logs:DescribeResourcePolicies",
          "logs:DescribeLogGroups",
        ])
      )
    ])
    error_message = "Log delivery must allow exactly the eight CloudWatch Logs delivery actions on every resource."
  }
}

run "log_delivery_and_validation_are_the_only_statements_on_every_resource" {
  command = plan

  assert {
    condition = toset([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Sid if s.Effect == "Allow" && contains(flatten([s.Resource]), "*")
    ]) == toset(["ListAndDescribeForRefresh", "LogDeliveryForStateMachines", "ValidateStateMachineDefinitions"])
    error_message = "Only the refresh listing, log delivery and state machine validation statements may apply to every resource."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || !contains(flatten([s.Resource]), "*") || !anytrue([
        for a in flatten([s.Action]) : strcontains(a, "*")
      ])
    ])
    error_message = "No statement on every resource may use an action wildcard."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Effect != "Allow" || !contains(flatten([s.Resource]), "*") || !anytrue([
        for a in flatten([s.Action]) : startswith(a, "iam:") && !startswith(a, "iam:List")
      ])
    ])
    error_message = "No IAM write action may apply to every resource."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Sid != "ManageNamedLogGroups" || (
        flatten([s.Action]) == ["logs:*"] && length(flatten([s.Resource])) == 2 && !contains(flatten([s.Resource]), "*")
      )
    ])
    error_message = "Managing log groups must stay limited to the named log group ARNs."
  }
}

run "apply_role_can_validate_state_machine_definitions_before_creating_them" {
  command = plan

  assert {
    condition = length([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement : s
      if s.Sid == "ValidateStateMachineDefinitions"
    ]) == 1
    error_message = "The apply role policy must have exactly one ValidateStateMachineDefinitions statement."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement :
      s.Sid != "ValidateStateMachineDefinitions" || (
        s.Effect == "Allow" &&
        flatten([s.Resource]) == ["*"] &&
        flatten([s.Action]) == ["states:ValidateStateMachineDefinition"]
      )
    ])
    error_message = "Validation must allow only states:ValidateStateMachineDefinition, on every resource, because the action cannot be scoped."
  }
}

run "apply_role_can_manage_event_source_mappings_only_for_named_functions" {
  command = plan

  assert {
    condition = length([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement : s
      if s.Sid == "ManageEventSourceMappingsForNamedFunctions" &&
      s.Effect == "Allow" &&
      contains(flatten([s.Action]), "lambda:CreateEventSourceMapping") &&
      alltrue([for r in flatten([s.Resource]) : r != "*" && strcontains(r, ":event-source-mapping:")]) &&
      length(try(s.Condition.ArnLike["lambda:FunctionArn"], [])) > 0
    ]) == 1
    error_message = "The apply role must create event source mappings, only for the project's named functions."
  }

  assert {
    condition = length([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement : s
      if s.Sid == "ReadAndTagEventSourceMappings" &&
      alltrue([for a in flatten([s.Action]) : contains(["lambda:GetEventSourceMapping", "lambda:ListTags", "lambda:TagResource", "lambda:UntagResource"], a)]) &&
      alltrue([for r in flatten([s.Resource]) : r != "*" && strcontains(r, ":event-source-mapping:")])
    ]) == 1
    error_message = "Reading and tagging event source mappings must stay limited to this account's mapping ARNs; tag requests carry no function ARN to condition on."
  }

  assert {
    condition = length([
      for s in jsondecode(aws_iam_role_policy.apply.policy).Statement : s
      if s.Sid == "ListAndDescribeForRefresh" &&
      s.Effect == "Allow" &&
      contains(flatten([s.Action]), "lambda:GetEventSourceMapping") &&
      flatten([s.Resource]) == ["*"]
    ]) == 1
    error_message = "The apply role must read event source mappings on every resource, because AWS authorises a read of a deleted mapping against \"*\" and Terraform cannot refresh or finish deleting it otherwise."
  }
}
