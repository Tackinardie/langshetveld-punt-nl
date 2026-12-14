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
