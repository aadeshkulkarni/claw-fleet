#!/usr/bin/env bash
#
# One-command deployment: creates GCE VM, firewall rules, and boots ClawFleet.
#
# Usage:
#   ./deploy/deploy-vm.sh <gcp-project-id> [zone] [machine-type]
#
# Prerequisites:
#   1. Images pushed to Artifact Registry  (./deploy/push-images.sh)
#   2. Secret "clawfleet-env" in Secret Manager
#
set -euo pipefail

PROJECT_ID="${1:?Usage: $0 <gcp-project-id> [zone] [machine-type]}"
ZONE="${2:-asia-south1-a}"
MACHINE_TYPE="${3:-e2-standard-2}"
VM_NAME="clawfleet-vm"

echo "==> Setting project to ${PROJECT_ID}..."
gcloud config set project "${PROJECT_ID}"

echo "==> Creating firewall rules..."
gcloud compute firewall-rules create clawfleet-allow-lb \
  --allow=tcp:3001,tcp:3002 \
  --target-tags=clawfleet-vm \
  --source-ranges=0.0.0.0/0 \
  --description="Allow HTTP to orchestrator and dashboard" \
  --quiet 2>/dev/null || echo "    (firewall rule already exists)"

echo "==> Creating VM ${VM_NAME} (${MACHINE_TYPE}) in ${ZONE}..."
gcloud compute instances create "${VM_NAME}" \
  --zone="${ZONE}" \
  --machine-type="${MACHINE_TYPE}" \
  --image-family=cos-stable \
  --image-project=cos-cloud \
  --boot-disk-size=30GB \
  --scopes=cloud-platform \
  --tags=clawfleet-vm \
  --metadata-from-file=startup-script=deploy/gce-startup.sh

echo ""
echo "==> VM created. It will pull images and start automatically."
echo "    To check status:"
echo "      gcloud compute ssh ${VM_NAME} --zone=${ZONE} -- 'docker ps'"
echo ""
echo "    External IP:"
gcloud compute instances describe "${VM_NAME}" --zone="${ZONE}" \
  --format='get(networkInterfaces[0].accessConfigs[0].natIP)'
echo ""
echo "    Dashboard: http://<external-ip>:3002"
echo "    Orchestrator health: http://<external-ip>:3001/health"
