locals {
  naam = "langshetveld-${var.omgeving}"
}

# Container Registry: hier zet GitHub Actions de API-images neer.
resource "scaleway_registry_namespace" "main" {
  name        = local.naam
  description = "Images van langshetveld.nl (${var.omgeving})"
  is_public   = false
}

# Database: PostgreSQL in Amsterdam (T1, T9).
# Scaleway eist minstens één cijfer, hoofdletter, kleine letter en leesteken.
resource "random_password" "db" {
  length      = 32
  special     = true
  min_numeric = 1
  min_upper   = 1
  min_lower   = 1
  min_special = 1
}

resource "scaleway_rdb_instance" "main" {
  name           = local.naam
  node_type      = var.db_node_type
  engine         = "PostgreSQL-16"
  is_ha_cluster  = false
  user_name      = "langshetveld_admin"
  password       = random_password.db.result
  disable_backup = false

  # T13: Block Storage. De dagelijkse back-ups zijn dan snapshots, en die zijn versleuteld; logische back-ups
  # (bij een lokale schijf) niet. De opslag kan wel groeien, maar niet krimpen.
  volume_type       = "sbs_5k"
  volume_size_in_gb = var.db_opslag_gb

  backup_schedule_frequency = 24
  backup_schedule_retention = var.db_backup_dagen
  # V2: geldt voor logische back-ups, bijvoorbeeld een die je met de hand maakt. Zonder deze instelling mag
  # Scaleway die in een andere regio bewaren.
  backup_same_region = true

  # V1, NFR-SEC-02: gegevens op schijf versleuteld, met een sleutel die Scaleway beheert. Op een bestaande
  # database kopieert Scaleway alles naar een versleutelde schijf, met enkele seconden onderbreking.
  # Kan daarna niet meer uit.
  encryption_at_rest = true

  # Openbaar eindpunt, zodat de container en de nachtelijke taak de database bereiken.
  # Sinds provider 2.95 expliciet aanzetten en uitlezen via public_endpoint (load_balancer is vervallen).
  public_exposition = true

  tags = ["langshetveld", var.omgeving]

  # De uitrol past wijzigingen zonder vragen toe. Een wijziging die de database zou vervangen, moet mislukken.
  lifecycle {
    prevent_destroy = true
  }
}

# Open punt 4 (docs/uitrol.md, B3): de API en de nachtelijke taak loggen in met een eigen gebruiker zonder
# rechten op tabellen of schema. De uitrol maakt die gebruiker lid van langshetveld_api, langshetveld_platform
# en langshetveld_auth (apps/api/src/db/uitrol.ts). De beheergebruiker draait alleen de migraties.
resource "random_password" "api_db" {
  length      = 32
  special     = true
  min_numeric = 1
  min_upper   = 1
  min_lower   = 1
  min_special = 1
}

resource "scaleway_rdb_user" "api" {
  instance_id = scaleway_rdb_instance.main.id
  name        = "langshetveld_app"
  password    = random_password.api_db.result
  is_admin    = false
}

locals {
  # TLS met het certificaat van deze instantie (DATABASE_CA), zie apps/api/src/db/verbinding.ts.
  # Geen sslmode in de URL: de driver zou die als controle tegen de publieke CA's opvatten.
  database_naam        = "langshetveld_db"
  database_adres       = "${scaleway_rdb_instance.main.public_endpoint["ip"]}:${scaleway_rdb_instance.main.public_endpoint["port"]}/${local.database_naam}"
  database_url         = "postgres://${scaleway_rdb_user.api.name}:${urlencode(random_password.api_db.result)}@${local.database_adres}"
  database_url_beheer  = "postgres://${scaleway_rdb_instance.main.user_name}:${urlencode(random_password.db.result)}@${local.database_adres}"
  database_certificaat = scaleway_rdb_instance.main.certificate
}

# De database zelf maakt de uitrol aan met SQL, als de beheergebruiker (apps/api/src/db/uitrol.ts). Een door
# Scaleway beheerde database is van _rdb_superadmin: dan mag de beheergebruiker geen CONNECT verlenen aan de
# API-gebruiker en geen rechten op schema public doorgeven. Als eigenaar mag hij dat wel. Scaleway noemt dit
# een "non-managed logical database"; de rechten regelen we zelf in SQL.

# Bestanden (logo's, profielfoto's, importbestanden): privé bucket.
resource "scaleway_object_bucket" "bestanden" {
  name = "${local.naam}-bestanden"
  tags = { omgeving = var.omgeving }

  lifecycle {
    prevent_destroy = true
  }
}

# Front-end: statische bestanden van apps/web, via Edge Services (B2) als bucket-website. De bucket is privé
# (geen lijst van de inhoud); de bestanden zelf zijn openbaar leesbaar (public-read bij het uploaden). Geen
# bucketbeleid: dat zou de uitrolsleutel buitensluiten, want met een beleid geldt alleen wat erin staat.
resource "scaleway_object_bucket" "web" {
  name = "${local.naam}-web"
  tags = { omgeving = var.omgeving }
}

# V1, NFR-SEC-02: elk nieuw bestand wordt versleuteld opgeslagen (SSE-ONE, sleutels bij Scaleway). Lezen en
# tijdelijke links werken ongewijzigd. Bestanden van vóór deze instelling blijven onversleuteld; de front-end
# wordt bij elke uitrol opnieuw geüpload. De state-bucket staat niet in Terraform, zie docs/uitrol.md (A2).
resource "scaleway_object_bucket_server_side_encryption_configuration" "versleuteld" {
  for_each = {
    bestanden = scaleway_object_bucket.bestanden.name
    web       = scaleway_object_bucket.web.name
  }
  bucket = each.value

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "scaleway_object_bucket_website_configuration" "web" {
  bucket = scaleway_object_bucket.web.name
  index_document {
    suffix = "index.html"
  }
  error_document {
    key = "index.html"
  }
}

# Sleutels voor de inlogmodule (besluit A8). Ze staan alleen in de Terraform-state en als geheime
# omgevingsvariabelen van de container. Vervangen: een nieuwe sleutel met een hoger nummer vooraan
# in TWEESTAP_SLEUTELS zetten en de oude laten staan, zodat bestaande geheimen leesbaar blijven.
resource "random_bytes" "tweestap" {
  length = 32
}

resource "random_bytes" "herstelcode" {
  length = 32
}

# API: Serverless Containers.
resource "scaleway_container_namespace" "main" {
  name        = local.naam
  description = "API van langshetveld.nl (${var.omgeving})"
}

# Scaleway eist bij 560 mvCPU minstens 560 MB geheugen; 560/1024 is hun standaardcombinatie.
resource "scaleway_container" "api" {
  name           = "api"
  namespace_id   = scaleway_container_namespace.main.id
  registry_image = "${scaleway_registry_namespace.main.endpoint}/api:${var.api_image_tag}"
  port           = 8080
  cpu_limit      = 560
  memory_limit   = 1024
  min_scale      = 0
  max_scale      = var.omgeving == "prod" ? 5 : 1
  privacy        = "public"
  protocol       = "http1"
  deploy         = true

  environment_variables = {
    OMGEVING    = var.omgeving
    DATABASE_CA = local.database_certificaat
    # B1: adres van de front-end (links in e-mails, toegestane Origin) en de mailinstellingen (A7).
    APP_URL          = "https://${var.web_domein}"
    MAIL_AFZENDER    = var.mail_afzender
    MAIL_MAX_PER_UUR = var.mail_max_per_uur
    # MCP-koppeling (docs/requirements/10-ai-koppeling.md): adres voor AI-apps en de noodknop (MCP-BEH-08).
    API_URL               = "https://${var.api_domein}"
    AI_KOPPELING          = var.ai_koppeling
    AI_KOPPELING_UIT_VOOR = join(",", var.ai_koppeling_uit_voor)
    AI_DIRECT_PER_UUR     = tostring(var.ai_direct_per_uur)
    # T5, B6: de privé bucket voor bestanden.
    S3_BUCKET   = scaleway_object_bucket.bestanden.name
    S3_REGIO    = var.regio
    S3_ENDPOINT = "https://s3.${var.regio}.scw.cloud"
  }

  # SMTP_URL alleen als die is ingevuld: zonder blijven mails in de wachtrij (test), en start productie niet.
  secret_environment_variables = merge(var.smtp_url == "" ? {} : { SMTP_URL = var.smtp_url }, {
    # Besluit A8c en A8d: sleutel voor het versleutelen van tweestapsgeheimen (met sleutelnummer 1)
    # en de geheime sleutel voor de hash van herstelcodes.
    TWEESTAP_SLEUTELS   = "1:${random_bytes.tweestap.base64}"
    HERSTELCODE_SLEUTEL = random_bytes.herstelcode.base64
    # B10: sleutel met alleen rechten op objecten in Object Storage van dit project.
    S3_TOEGANGSSLEUTEL = var.s3_toegangssleutel
    S3_GEHEIM          = var.s3_geheim
    DATABASE_URL       = local.database_url
  })
}

# Nachtelijke taak (API-04, techniek 03): Serverless Job met hetzelfde image, elke nacht om 03:00.
# Anonimiseert spelers na de bewaartermijn en ruimt logboek, foto's, imports en inloggegevens op.
# De geheimen staan in Secret Manager en komen als omgevingsvariabelen in de job.
locals {
  job_geheimen = {
    DATABASE_URL       = local.database_url
    S3_TOEGANGSSLEUTEL = var.s3_toegangssleutel
    S3_GEHEIM          = var.s3_geheim
  }
}

resource "scaleway_secret" "nachtelijk" {
  for_each    = toset(["DATABASE_URL", "S3_TOEGANGSSLEUTEL", "S3_GEHEIM"])
  name        = "${local.naam}-nachtelijk-${lower(replace(each.key, "_", "-"))}"
  description = "${each.key} voor de nachtelijke taak (${var.omgeving})"
  tags        = ["langshetveld", var.omgeving]
}

resource "scaleway_secret_version" "nachtelijk" {
  for_each  = scaleway_secret.nachtelijk
  secret_id = each.value.id
  data      = local.job_geheimen[each.key]
}

resource "scaleway_job_definition" "nachtelijk" {
  name            = "${local.naam}-nachtelijk"
  description     = "Nachtelijke taak van langshetveld.nl (${var.omgeving})"
  image_uri       = "${scaleway_registry_namespace.main.endpoint}/api:${var.api_image_tag}"
  startup_command = ["node", "dist/nachtelijk.js"]
  cpu_limit       = 280
  memory_limit    = 512
  # In MiB; de taak schrijft niets naar schijf.
  local_storage_capacity = 1000
  timeout                = "30m"

  cron {
    schedule = "0 3 * * *"
    timezone = "Europe/Amsterdam"
  }

  env = {
    OMGEVING    = var.omgeving
    DATABASE_CA = local.database_certificaat
    S3_BUCKET   = scaleway_object_bucket.bestanden.name
    S3_REGIO    = var.regio
    S3_ENDPOINT = "https://s3.${var.regio}.scw.cloud"
  }

  dynamic "secret_reference" {
    for_each = scaleway_secret.nachtelijk
    content {
      secret_id      = secret_reference.value.id
      secret_version = scaleway_secret_version.nachtelijk[secret_reference.key].revision
      environment    = secret_reference.key
    }
  }
}

# B2: eigen domeinen. Scaleway controleert bij het aanmaken dat het CNAME-record bestaat; daarom komen het
# certificaat en het domein van de API er pas bij met dns_klaar = true (zie docs/uitrol.md, A7). Tot dan
# werkt de front-end op het eigen adres van Edge Services en de API op het adres van de container.
locals {
  # Het vaste adres van de pipeline (default_fqdn van de DNS-stap blijft leeg zonder eigen domein).
  edge_adres = "${scaleway_edge_services_pipeline.web.id}.svc.edge.scw.cloud"
}

resource "scaleway_edge_services_plan" "main" {
  name = "starter"
}

resource "scaleway_edge_services_pipeline" "web" {
  name        = "${local.naam}-web"
  description = "Front-end van langshetveld.nl (${var.omgeving})"
  depends_on  = [scaleway_edge_services_plan.main]
}

resource "scaleway_edge_services_backend_stage" "web" {
  pipeline_id = scaleway_edge_services_pipeline.web.id
  s3_backend_config {
    bucket_name   = scaleway_object_bucket.web.name
    bucket_region = var.regio
    is_website    = true
  }
}

resource "scaleway_edge_services_cache_stage" "web" {
  pipeline_id      = scaleway_edge_services_pipeline.web.id
  backend_stage_id = scaleway_edge_services_backend_stage.web.id
  # Na het uploaden van een nieuwe front-end zet de uitrol hier de versie: dat leegt de cache.
  refresh_cache = var.web_versie
}

resource "scaleway_edge_services_tls_stage" "web" {
  count               = var.dns_klaar ? 1 : 0
  pipeline_id         = scaleway_edge_services_pipeline.web.id
  cache_stage_id      = scaleway_edge_services_cache_stage.web.id
  managed_certificate = true
}

resource "scaleway_edge_services_dns_stage" "web" {
  pipeline_id    = scaleway_edge_services_pipeline.web.id
  fqdns          = var.dns_klaar ? [var.web_domein] : []
  tls_stage_id   = var.dns_klaar ? scaleway_edge_services_tls_stage.web[0].id : null
  cache_stage_id = var.dns_klaar ? null : scaleway_edge_services_cache_stage.web.id
}

resource "scaleway_edge_services_head_stage" "web" {
  pipeline_id   = scaleway_edge_services_pipeline.web.id
  head_stage_id = scaleway_edge_services_dns_stage.web.id
}

resource "scaleway_container_domain" "api" {
  count        = var.dns_klaar ? 1 : 0
  container_id = scaleway_container.api.id
  hostname     = var.api_domein
}

