#!/usr/bin/env bash
#
# GCE VM startup script for ClawFleet (Ubuntu).
# Runs on first boot and every reboot.
#
# Prerequisites:
#   - VM has "cloud-platform" scope
#   - Secret "clawfleet-env" exists in Secret Manager
#   - Artifact Registry repo "clawfleet" exists in asia-south1
#
set -euo pipefail

WORK_DIR="/opt/clawfleet"
REGION="asia-south1"
MARKER="/opt/clawfleet/.installed"

# ── 1. Install Docker + Docker Compose (first boot only) ──
if [ ! -f "$MARKER" ]; then
  echo "==> First boot: installing Docker..."
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg apt-transport-https

  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg

  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
    https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" \
    > /etc/apt/sources.list.d/docker.list

  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

  systemctl enable docker
  systemctl start docker

  mkdir -p "${WORK_DIR}/data/workspaces"
  touch "$MARKER"
  echo "==> Docker installed."
fi

cd "${WORK_DIR}"

# ── 2. Get project ID from metadata server ──
PROJECT_ID=$(curl -sf "http://metadata.google.internal/computeMetadata/v1/project/project-id" \
  -H "Metadata-Flavor: Google")
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/clawfleet"

# ── 3. Authenticate Docker with Artifact Registry ──
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet 2>/dev/null || true

# ── 4. Pull secrets from Secret Manager ──
gcloud secrets versions access latest --secret=clawfleet-env > "${WORK_DIR}/.env"
chmod 600 "${WORK_DIR}/.env"

# ── 5. Pull the runtime image so the orchestrator can use it ──
docker pull "${REGISTRY}/runtime:latest" || true

# ── 6. Write docker-compose.yml ──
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

# ── 7. Pull latest images and start ──
docker compose pull
docker compose up -d

echo "==> ClawFleet started successfully."
