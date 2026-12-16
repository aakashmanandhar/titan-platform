terraform {
  required_version = ">= 1.6"
  required_providers {
    databricks = {
      source  = "databricks/databricks"
      version = "~> 1.60"
    }
  }
}

# Auth comes from DATABRICKS_HOST / DATABRICKS_TOKEN env vars; never hard-coded.
provider "databricks" {}
