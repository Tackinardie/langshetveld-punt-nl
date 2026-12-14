terraform {
  required_version = ">= 1.6"

  required_providers {
    scaleway = {
      source  = "scaleway/scaleway"
      version = "~> 2.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # De state staat in een aparte bucket in Scaleway Object Storage (zie README).
  # Bucket, sleutel en project geef je mee met -backend-config=omgevingen/<omgeving>.backend.hcl
  backend "s3" {}
}

provider "scaleway" {
  region     = var.regio
  zone       = "${var.regio}-1"
  project_id = var.project_id
}
