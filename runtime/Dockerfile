FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates git \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g openclaw@latest

RUN mkdir -p /root/.openclaw/extensions/clawfleet-tools \
             /workspace

COPY openclaw-plugin/ /root/.openclaw/extensions/clawfleet-tools/

WORKDIR /root/.openclaw/extensions/clawfleet-tools
RUN npm install --ignore-scripts

COPY openclaw.json /root/.openclaw/openclaw.json
COPY workspace/ /opt/clawfleet/workspace-template/

WORKDIR /workspace

ENV NODE_OPTIONS="--max-old-space-size=896"

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 18789

ENTRYPOINT ["/entrypoint.sh"]
