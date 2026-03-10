#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:?Usage: $0 <gcp-project-id> [region]}"
REGION="${2:-asia-south1}"
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/clawfleet"

echo "==> Authenticating Docker with Artifact Registry..."
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet

# Ensure buildx builder exists for multi-platform builds (Mac ARM → GCE AMD64)
docker buildx inspect clawfleet-builder >/dev/null 2>&1 || \
  docker buildx create --name clawfleet-builder --use
docker buildx use clawfleet-builder

echo "==> Building and pushing images (linux/amd64)..."

docker buildx build --platform linux/amd64 \
  -t "${REGISTRY}/gateway:latest" \
  -f gateway/Dockerfile . --push

docker buildx build --platform linux/amd64 \
  -t "${REGISTRY}/orchestrator:latest" \
  -f orchestrator/Dockerfile . --push

docker buildx build --platform linux/amd64 \
  -t "${REGISTRY}/dashboard:latest" \
  -f dashboard/Dockerfile ./dashboard --push

docker buildx build --platform linux/amd64 \
  -t "${REGISTRY}/runtime:latest" \
  -f runtime/Dockerfile ./runtime --push

echo "==> Done. Images pushed to ${REGISTRY}"
