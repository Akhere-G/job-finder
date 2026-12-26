locals {
  google_identity_provider  = "accounts.google.com"
  web_identity_audience     = "sts.amazonaws.com"
  creates_web_dispatch_role = var.web_service_account_unique_id != ""
  web_dispatch_role_count   = local.creates_web_dispatch_role ? 1 : 0
}
