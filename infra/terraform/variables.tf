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

variable "db_opslag_gb" {
  description = "Opslag van de database in GB, een veelvoud van 5 (T13); kan alleen groter worden"
  type        = number
  default     = 5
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

# B1: instellingen van de container.
variable "mail_afzender" {
  description = "Afzender van de e-mails (A7)"
  type        = string
  default     = "langshetveld.nl <noreply@langshetveld.nl>"
}

variable "mail_max_per_uur" {
  description = "Maximum aantal e-mails per uur, iets onder de limiet van het mailpakket (A7)"
  type        = number
  default     = 100
}

variable "smtp_url" {
  description = "smtp://gebruiker:wachtwoord@server:587 uit GitHub Secrets; leeg = mails blijven in de wachtrij"
  type        = string
  sensitive   = true
  default     = ""
}

# B2: eigen domeinen.
variable "web_domein" {
  description = "Domein van de front-end, bijv. test.langshetveld.nl"
  type        = string
}

variable "api_domein" {
  description = "Domein van de API, bijv. api.test.langshetveld.nl"
  type        = string
}

variable "dns_klaar" {
  description = "true zodra de CNAME-records van web_domein en api_domein bestaan (A7)"
  type        = bool
  default     = false
}

variable "web_versie" {
  description = "Versie van de front-end; een nieuwe waarde leegt de cache van Edge Services"
  type        = string
  default     = ""
}

# MCP-BEH-08: noodknop voor alle clubs of voor één club. Een wijziging geldt na de volgende uitrol.
variable "ai_koppeling" {
  description = "aan of uit; uit = de MCP-koppeling werkt bij geen enkele club"
  type        = string
  default     = "uit"

  validation {
    condition     = contains(["aan", "uit"], var.ai_koppeling)
    error_message = "ai_koppeling moet aan of uit zijn."
  }
}

variable "ai_koppeling_uit_voor" {
  description = "Id's van clubs waarvoor de MCP-koppeling uit staat"
  type        = list(string)
  default     = []
}

# MCP-VST-06: rem op veel losse wijzigingen achter elkaar.
variable "ai_direct_per_uur" {
  description = "Na zoveel directe wijzigingen met de clubsleutel in een uur wordt de volgende een voorstel"
  type        = number
  default     = 20
}
