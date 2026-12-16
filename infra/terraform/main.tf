locals {
  catalog_name = var.environment == "prod" ? "titan" : "titan_dev"
  layers = {
    bronze = "Raw source data, append-only, as ingested."
    silver = "Cleaned, typed, deduplicated, conformed."
    gold   = "Star schema + ML features served to the app."
    ml     = "Model features, predictions and registered models."
    rag    = "Knowledge-base documents and chunks for retrieval."
  }
}

resource "databricks_catalog" "titan" {
  name    = local.catalog_name
  comment = "Titan health & fitness platform (${var.environment}). Managed by Terraform."
  properties = {
    project     = "titan"
    environment = var.environment
    data_class  = "public-open-data"
  }
}

resource "databricks_schema" "layer" {
  for_each     = local.layers
  catalog_name = databricks_catalog.titan.name
  name         = each.key
  comment      = each.value
}

# --- Least-privilege grants ---------------------------------------------------
# Pipeline can create/modify in every layer.
resource "databricks_grants" "catalog" {
  catalog = databricks_catalog.titan.name
  grant {
    principal  = var.pipeline_principal
    privileges = ["USE_CATALOG", "CREATE_SCHEMA"]
  }
  grant {
    principal  = var.reader_principal
    privileges = ["USE_CATALOG"]
  }
}

resource "databricks_grants" "pipeline_schemas" {
  for_each = databricks_schema.layer
  schema   = each.value.id
  dynamic "grant" {
    for_each = each.key == "gold" ? [1] : []
    content {
      principal  = var.reader_principal
      privileges = ["USE_SCHEMA", "SELECT"]
    }
  }
  grant {
    principal  = var.pipeline_principal
    privileges = ["USE_SCHEMA", "CREATE_TABLE", "CREATE_VIEW", "CREATE_FUNCTION", "MODIFY", "SELECT"]
  }
}

# Landing volume for immutable bronze Parquet snapshots written by Dagster.
resource "databricks_volume" "landing" {
  name         = "landing"
  catalog_name = databricks_catalog.titan.name
  schema_name  = databricks_schema.layer["bronze"].name
  volume_type  = "MANAGED"
  comment      = "Raw source snapshots (Parquet), one folder per source."
}

resource "databricks_grants" "landing" {
  volume = databricks_volume.landing.id
  grant {
    principal  = var.pipeline_principal
    privileges = ["READ_VOLUME", "WRITE_VOLUME"]
  }
}
