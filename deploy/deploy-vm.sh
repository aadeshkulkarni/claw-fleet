#!/usr/bin/env bash
#
# One-command deployment: creates GCE VM, firewall rules, and boots ClawFleet.
#
# Usage:
#   ./deploy/deploy-vm.sh [zone] [machine-type]
#
# Prerequisites:
#   1. gcloud authenticated and project set  (gcloud config set project <id>)
#   2. Images pushed to Artifact Registry    (./deploy/push-images.sh)
#   3. Secret "clawfleet-env" in Secret Manager
#
set -euo pipefail

ZONE="${1:-asia-south1-a}"
MACHINE_TYPE="${2:-e2-standard-2}"
VM_NAME="clawfleet-vm"
PROJECT_ID=$(gcloud config get-value project 2>/dev/null)

echo "==> Project: ${PROJECT_ID}"
echo "==> Zone: ${ZONE}, Machine: ${MACHINE_TYPE}"

echo ""
echo "==> Creating firewall rules..."
gcloud compute firewall-rules create clawfleet-allow-http \
  --allow=tcp:3001,tcp:3002 \
  --target-tags=clawfleet-vm \
  --source-ranges=0.0.0.0/0 \
  --description="Allow HTTP to ClawFleet orchestrator and dashboard" \
  --quiet 2>/dev/null || echo "    (firewall rule already exists)"

echo ""
echo "==> Creating VM ${VM_NAME}..."
gcloud compute instances create "${VM_NAME}" \
  --zone="${ZONE}" \
  --machine-type="${MACHINE_TYPE}" \
  --image-family=ubuntu-2204-lts \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB \
  --boot-disk-type=pd-ssd \
  --scopes=cloud-platform \
  --tags=clawfleet-vm \
  --metadata-from-file=startup-script=deploy/gce-startup.sh

echo ""
echo "==> VM created. Startup script will install Docker and launch ClawFleet."
echo "    This takes ~3-5 minutes on first boot."
echo ""
echo "    External IP:"
EXTERNAL_IP=$(gcloud compute instances describe "${VM_NAME}" --zone="${ZONE}" \
  --format='get(networkInterfaces[0].accessConfigs[0].natIP)')
echo "    ${EXTERNAL_IP}"
echo ""
echo "    Dashboard:            http://${EXTERNAL_IP}:3002"
echo "    Orchestrator health:  http://${EXTERNAL_IP}:3001/health"
echo ""
echo "    To check startup progress:"
echo "      gcloud compute ssh ${VM_NAME} --zone=${ZONE} -- 'sudo journalctl -u google-startup-scripts -f'"
echo ""
echo "    To check running containers:"
echo "      gcloud compute ssh ${VM_NAME} --zone=${ZONE} -- 'sudo docker ps'"
