mock_provider "aws" {}

run "accepts_a_valid_alert_address" {
  command = plan

  variables {
    budget_alert_emails = ["alerts@example.com"]
  }
}

run "rejects_an_empty_address_list" {
  command = plan

  variables {
    budget_alert_emails = []
  }

  expect_failures = [var.budget_alert_emails]
}

run "rejects_an_empty_address" {
  command = plan

  variables {
    budget_alert_emails = [""]
  }

  expect_failures = [var.budget_alert_emails]
}

run "rejects_an_address_that_is_not_an_email" {
  command = plan

  variables {
    budget_alert_emails = ["not-an-email"]
  }

  expect_failures = [var.budget_alert_emails]
}

run "rejects_one_bad_address_among_valid_ones" {
  command = plan

  variables {
    budget_alert_emails = ["alerts@example.com", "not-an-email"]
  }

  expect_failures = [var.budget_alert_emails]
}

run "rejects_a_warning_threshold_at_or_above_the_critical_threshold" {
  command = plan

  variables {
    budget_alert_emails = ["alerts@example.com"]
    budget_warning_usd  = 19
    budget_critical_usd = 19
  }

  expect_failures = [var.budget_limit_usd]
}

run "rejects_a_critical_threshold_above_the_limit" {
  command = plan

  variables {
    budget_alert_emails = ["alerts@example.com"]
    budget_critical_usd = 30
    budget_limit_usd    = 25
  }

  expect_failures = [var.budget_limit_usd]
}
