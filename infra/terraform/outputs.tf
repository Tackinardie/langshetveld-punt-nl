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
