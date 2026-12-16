output "catalog" {
  value = databricks_catalog.titan.name
}

output "schemas" {
  value = [for s in databricks_schema.layer : s.id]
}
