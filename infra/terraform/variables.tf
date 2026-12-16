variable "environment" {
  description = "dev or prod"
  type        = string
  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "environment must be dev or prod."
  }
}

variable "pipeline_principal" {
  description = "User or service principal that runs the pipeline (writes bronze/silver/gold)."
  type        = string
}

variable "reader_principal" {
  description = "Principal allowed to read gold only (API / snapshot exporter)."
  type        = string
  default     = "account users"
}
