mock_provider "aws" {}

variables {
  budget_alert_emails = ["alerts@example.com"]
}

run "names_and_tags_follow_the_convention" {
  command = plan

  assert {
    condition     = local.name_prefix == "buzzscout-production"
    error_message = "The name prefix must be buzzscout-<environment>."
  }

  assert {
    condition = local.common_tags == {
      Project     = "buzzscout"
      Environment = "production"
      ManagedBy   = "terraform"
      Repository  = "Akhere-G/job-finder"
    }
    error_message = "The common tags must be Project, Environment, ManagedBy and Repository."
  }

  assert {
    condition     = startswith(aws_budgets_budget.monthly.name, local.name_prefix)
    error_message = "The budget name must start with the name prefix."
  }
}

run "monthly_cost_budget_alerts_on_actual_spend_at_both_thresholds" {
  command = plan

  assert {
    condition     = aws_budgets_budget.monthly.budget_type == "COST" && aws_budgets_budget.monthly.time_unit == "MONTHLY"
    error_message = "The budget must be a monthly cost budget."
  }

  assert {
    condition     = aws_budgets_budget.monthly.limit_amount == "25" && aws_budgets_budget.monthly.limit_unit == "USD"
    error_message = "The budget limit must default to 25 USD."
  }

  assert {
    condition     = length(aws_budgets_budget.monthly.notification) == 2
    error_message = "The budget must have exactly two notifications."
  }

  assert {
    condition     = toset([for n in aws_budgets_budget.monthly.notification : n.threshold]) == toset([13, 19])
    error_message = "The notification thresholds must default to 13 and 19 USD."
  }

  assert {
    condition = alltrue([
      for n in aws_budgets_budget.monthly.notification :
      n.threshold_type == "ABSOLUTE_VALUE" && n.notification_type == "ACTUAL" && n.comparison_operator == "GREATER_THAN"
    ])
    error_message = "Every notification must fire on actual spend above an absolute value."
  }

  assert {
    condition = alltrue([
      for n in aws_budgets_budget.monthly.notification :
      toset(n.subscriber_email_addresses) == toset(var.budget_alert_emails)
    ])
    error_message = "Every notification must go to the budget_alert_emails subscribers."
  }
}

run "thresholds_and_limit_come_from_variables" {
  command = plan

  variables {
    budget_limit_usd    = 40
    budget_warning_usd  = 20
    budget_critical_usd = 30
    budget_alert_emails = ["first@example.com", "second@example.com"]
  }

  assert {
    condition     = aws_budgets_budget.monthly.limit_amount == "40"
    error_message = "The budget limit must come from budget_limit_usd."
  }

  assert {
    condition     = toset([for n in aws_budgets_budget.monthly.notification : n.threshold]) == toset([20, 30])
    error_message = "The thresholds must come from budget_warning_usd and budget_critical_usd."
  }

  assert {
    condition = alltrue([
      for n in aws_budgets_budget.monthly.notification :
      toset(n.subscriber_email_addresses) == toset(["first@example.com", "second@example.com"])
    ])
    error_message = "Every subscriber must be notified."
  }
}

run "credits_do_not_reduce_the_spend_the_budget_measures" {
  command = plan

  assert {
    condition     = length(aws_budgets_budget.monthly.cost_types) == 1
    error_message = "The budget must declare its cost types."
  }

  assert {
    condition     = alltrue([for c in aws_budgets_budget.monthly.cost_types : c.include_credit == false])
    error_message = "The budget must not count credits, so credits cannot hide spend."
  }
}
