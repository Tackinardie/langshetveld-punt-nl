output "registry_endpoint" {
  value = scaleway_registry_namespace.main.endpoint
}

output "api_url" {
  value = "https://${scaleway_container.api.domain_name}"
}

output "web_bucket" {
  value = scaleway_object_bucket.web.name
}

output "web_url" {
  value = scaleway_object_bucket_website_configuration.web.website_endpoint
}

# Voor de stap Database bijwerken in de uitrol (apps/api/src/db/uitrol.ts).
output "database_url_beheer" {
  value     = local.database_url_beheer
  sensitive = true
}

output "database_url_api" {
  value     = local.database_url
  sensitive = true
}

output "database_certificaat" {
  value = local.database_certificaat
}

output "api_db_gebruiker" {
  value = scaleway_rdb_user.api.name
}
