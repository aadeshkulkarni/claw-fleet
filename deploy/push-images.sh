#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:?Usage: $0 <gcp-project-id> [region]}"
REGION="${2:-asia-south1}"
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/clawfleet"

echo "==> Authenticating Docker with Artifact Registry..."
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet

echo "==> Building images..."
docker build -t "${REGISTRY}/gateway:latest"      -f gateway/Dockerfile .
docker build -t "${REGISTRY}/orchestrator:latest"  -f orchestrator/Dockerfile .
docker build -t "${REGISTRY}/dashboard:latest"     -f dashboard/Dockerfile ./dashboard
docker build -t "${REGISTRY}/runtime:latest"       -f runtime/Dockerfile ./runtime

echo "==> Pushing images..."
docker push "${REGISTRY}/gateway:latest"
docker push "${REGISTRY}/orchestrator:latest"
docker push "${REGISTRY}/dashboard:latest"
docker push "${REGISTRY}/runtime:latest"

echo "==> Done. Images pushed to ${REGISTRY}"
