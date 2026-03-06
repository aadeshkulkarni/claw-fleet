#!/bin/sh
set -e

CONFIG="/root/.openclaw/openclaw.json"
TEMPLATE_DIR="/opt/clawfleet/workspace-template"

# Substitute auth token placeholder in OpenClaw config
if [ -f "$CONFIG" ]; then
  sed -i "s|\${OPENCLAW_AUTH_TOKEN}|${OPENCLAW_AUTH_TOKEN:-dev-secret}|g" "$CONFIG"
fi

# Copy workspace template files into the bind-mounted /workspace
# (the bind mount overwrites the image's /workspace, so we stage and copy)
if [ -d "$TEMPLATE_DIR" ]; then
  cp -f "$TEMPLATE_DIR"/* /workspace/ 2>/dev/null || true
fi

# Inject today's date so the agent knows the current date
AGENTS="/workspace/AGENTS.md"
if [ -f "$AGENTS" ]; then
  CURRENT_DATE=$(date -u +"%A, %B %d, %Y")
  sed -i "s|{{CURRENT_DATE}}|${CURRENT_DATE}|g" "$AGENTS"
fi

exec openclaw gateway
