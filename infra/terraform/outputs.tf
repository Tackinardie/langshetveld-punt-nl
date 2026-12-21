output "registry_endpoint" {
  value = scaleway_registry_namespace.main.endpoint
}

output "api_url" {
  value = var.dns_klaar ? "https://${var.api_domein}" : scaleway_container.api.public_endpoint
}

output "web_bucket" {
  value = scaleway_object_bucket.web.name
}

output "web_url" {
  value = var.dns_klaar ? "https://${var.web_domein}" : "https://${scaleway_edge_services_dns_stage.web.default_fqdn}"
}

# A7: doelen van de CNAME-records.
output "dns_doel_web" {
  value = "${scaleway_edge_services_dns_stage.web.default_fqdn}."
}

output "dns_doel_api" {
  value = "${trimprefix(scaleway_container.api.public_endpoint, "https://")}."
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
