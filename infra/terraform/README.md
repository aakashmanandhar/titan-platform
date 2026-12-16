# Infrastructure as code: Unity Catalog

Creates the `titan_dev` / `titan` catalogs, the five layer schemas and least-privilege grants:
the pipeline principal can write everywhere, readers (API, snapshot exporter) can only `SELECT` from `gold`.

```bash
export DATABRICKS_HOST=... DATABRICKS_TOKEN=...      # from your shell or a secret manager, never a file in git
cp dev.tfvars.example dev.tfvars                      # *.tfvars is gitignored
terraform init
terraform plan  -var-file=dev.tfvars
terraform apply -var-file=dev.tfvars
```
Use a separate workspace/state per environment (`terraform workspace new prod`).
