#!/usr/bin/env bash
#
# GCE VM startup script for ClawFleet.
# Runs on every boot (Container-Optimized OS or Ubuntu with Docker).
#
# Prerequisites:
#   - VM has "cloud-platform" scope
#   - Secret "clawfleet-env" exists in Secret Manager
#   - Artifact Registry repo "clawfleet" exists
#
set -euo pipefail

WORK_DIR="/opt/clawfleet"
REGION="asia-south1"
PROJECT_ID=$(curl -s "http://metadata.google.internal/computeMetadata/v1/project/project-id" -H "Metadata-Flavor: Google")
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/clawfleet"

mkdir -p "${WORK_DIR}/data/workspaces"
cd "${WORK_DIR}"

# ── 1. Authenticate Docker with Artifact Registry ──
docker-credential-gcr configure-docker --registries="${REGION}-docker.pkg.dev" 2>/dev/null || \
  gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet 2>/dev/null || true

# ── 2. Pull secrets from Secret Manager ──
gcloud secrets versions access latest --secret=clawfleet-env > "${WORK_DIR}/.env"
chmod 600 "${WORK_DIR}/.env"

# ── 3. Write docker-compose.prod.yml ──
cat > "${WORK_DIR}/docker-compose.yml" <<COMPOSE
services:
  gateway:
    image: ${REGISTRY}/gateway:latest
    ports:
      - "3000:3000"
    env_file: .env
    environment:
      - ORCHESTRATOR_URL=http://orchestrator:3001
    depends_on:
      orchestrator:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - clawnet

  orchestrator:
    image: ${REGISTRY}/orchestrator:latest
    ports:
      - "3001:3001"
    env_file: .env
    environment:
      - DB_PATH=/data/clawfleet.db
      - DATA_ROOT=/data/workspaces
      - HOST_DATA_ROOT=${WORK_DIR}/data/workspaces
      - RUNTIME_IMAGE_NAME=${REGISTRY}/runtime:latest
      - DOCKER_NETWORK=clawfleet_clawnet
      - ORCHESTRATOR_INTERNAL_URL=http://orchestrator:3001
    volumes:
      - ./data:/data
      - /var/run/docker.sock:/var/run/docker.sock
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:3001/health"]
      interval: 5s
      timeout: 3s
      retries: 5
    restart: unless-stopped
    networks:
      - clawnet

  dashboard:
    image: ${REGISTRY}/dashboard:latest
    ports:
      - "3002:80"
    restart: unless-stopped
    networks:
      - clawnet

networks:
  clawnet:
    driver: bridge
COMPOSE

# ── 4. Pull latest images and start ──
docker compose pull
docker compose up -d

echo "ClawFleet started successfully."
