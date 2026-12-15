variable "omgeving" {
  description = "test of prod"
  type        = string
  validation {
    condition     = contains(["test", "prod"], var.omgeving)
    error_message = "Omgeving is test of prod."
  }
}

variable "project_id" {
  description = "Id van het Scaleway-project (langshetveld-test of langshetveld-prod)"
  type        = string
}

variable "regio" {
  description = "Scaleway-regio; altijd Amsterdam"
  type        = string
  default     = "nl-ams"
}

variable "db_node_type" {
  description = "Maat van de database"
  type        = string
  default     = "DB-DEV-S"
}

variable "db_backup_dagen" {
  description = "Aantal dagen dat back-ups bewaard blijven (test 7, prod 30)"
  type        = number
}

variable "api_image_tag" {
  description = "Tag van het API-image in de registry; wordt bij uitrol gezet door GitHub Actions"
  type        = string
  default     = "latest"
}

# Besluit B10: de sleutel van de API voor de bestandenbucket wordt per omgeving met de hand gemaakt in
# Scaleway IAM (alleen objecten lezen, schrijven en verwijderen in dit project) en staat in GitHub Secrets.
# Zo heeft de uitrolsleutel geen rechten nodig om sleutels aan te maken.
variable "s3_toegangssleutel" {
  description = "Access key van de IAM-applicatie langshetveld-api-<omgeving> (alleen Object Storage)"
  type        = string
  sensitive   = true
}

variable "s3_geheim" {
  description = "Secret key van de IAM-applicatie langshetveld-api-<omgeving>"
  type        = string
  sensitive   = true
}
