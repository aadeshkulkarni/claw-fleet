# ClawFleet — GCP Deployment Guide

This document covers three deployment strategies for ClawFleet on Google Cloud Platform, from simplest (prototype) to production-grade. **Option A is recommended** for initial deployment.

---

## Architecture Constraints

Before choosing an option, understand these hard requirements:

| Constraint | Why |
|-----------|-----|
| **Docker socket access** | The orchestrator dynamically creates per-user OpenClaw containers via `dockerode`. The deployment target must expose `/var/run/docker.sock`. |
| **Persistent storage** | SQLite database (`clawfleet.db`) and per-user workspace directories need durable storage that survives restarts. |
| **Outbound WebSocket** | Gateway uses Slack Socket Mode — a persistent outbound WebSocket. No inbound port needed for Slack traffic. |
| **Inbound HTTP** | The orchestrator needs a public URL for Google OAuth callbacks (`/oauth/callback`). The dashboard needs HTTPS access for admins. |
| **Per-user containers** | Each user gets a ~1GB RAM container. Plan VM sizing accordingly (e.g., 20 users ≈ 20GB RAM headroom). |

---

## Option A: Single GCE VM with Docker Compose (Recommended)

**Effort:** Low | **Monthly cost:** ~$30–80 | **Code changes:** None

Best for: Prototype, pilot rollout, teams under 50 users.

### Architecture

```
Internet
   │
   ├── HTTPS ──→ Cloud Load Balancer (managed SSL)
   │                ├── dashboard.clawfleet.dev  → VM:3002
   │                └── api.clawfleet.dev        → VM:3001
   │
   └── Slack Socket Mode (outbound from VM, no inbound needed)
   
┌─────────────────────────────────────────────────────────┐
│  GCE VM (e2-standard-2 or e2-standard-4)                │
│                                                          │
│  docker compose up -d                                    │
│  ┌──────────┐  ┌──────────────┐  ┌───────────┐          │
│  │ Gateway  │  │ Orchestrator │  │ Dashboard │          │
│  │ :3000    │  │ :3001        │  │ :3002     │          │
│  └──────────┘  └──────┬───────┘  └───────────┘          │
│                       │ /var/run/docker.sock             │
│                ┌──────┴──────┐                           │
│                │ claw-runtime│ (per-user, on-demand)     │
│                │ claw-runtime│                           │
│                │ ...         │                           │
│                └─────────────┘                           │
│                                                          │
│  Persistent Disk (/data)                                 │
│  ├── clawfleet.db                                        │
│  └── workspaces/<user_id>/                               │
└──────────────────────────────────────────────────────────┘
```

### Step-by-step Deployment

#### 1. Prerequisites

```bash
# Install gcloud CLI if not already
# https://cloud.google.com/sdk/docs/install

gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

#### 2. Create Artifact Registry repository

```bash
gcloud artifacts repositories create clawfleet \
  --repository-format=docker \
  --location=asia-south1 \
  --description="ClawFleet container images"

# Configure Docker auth
gcloud auth configure-docker asia-south1-docker.pkg.dev
```

#### 3. Build and push images

```bash
# From the project root
export REGISTRY=asia-south1-docker.pkg.dev/YOUR_PROJECT_ID/clawfleet

# Build and push all images
docker build -t $REGISTRY/gateway:latest   -f gateway/Dockerfile .
docker build -t $REGISTRY/orchestrator:latest -f orchestrator/Dockerfile .
docker build -t $REGISTRY/dashboard:latest -f dashboard/Dockerfile ./dashboard
docker build -t $REGISTRY/runtime:latest   -f runtime/Dockerfile  ./runtime

docker push $REGISTRY/gateway:latest
docker push $REGISTRY/orchestrator:latest
docker push $REGISTRY/dashboard:latest
docker push $REGISTRY/runtime:latest
```

Or use the provided script:

```bash
./deploy/push-images.sh YOUR_PROJECT_ID asia-south1
```

#### 4. Store secrets in Secret Manager

```bash
# Create the secret from your .env file
gcloud secrets create clawfleet-env \
  --data-file=.env \
  --replication-policy=automatic
```

#### 5. Create the GCE VM

```bash
gcloud compute instances create clawfleet-vm \
  --zone=asia-south1-a \
  --machine-type=e2-standard-2 \
  --image-family=cos-stable \
  --image-project=cos-cloud \
  --boot-disk-size=30GB \
  --scopes=cloud-platform \
  --tags=clawfleet-vm \
  --metadata-from-file=startup-script=deploy/gce-startup.sh
```

**VM sizing guide:**

| Users | Machine type | RAM | Monthly cost |
|-------|-------------|-----|-------------|
| 1–10 | e2-standard-2 | 8 GB | ~$50 |
| 10–25 | e2-standard-4 | 16 GB | ~$100 |
| 25–50 | e2-standard-8 | 32 GB | ~$200 |

Each OpenClaw runtime uses ~1GB RAM. The gateway + orchestrator + dashboard use ~500MB combined.

#### 6. Firewall rules

```bash
# Allow load balancer health checks + traffic
gcloud compute firewall-rules create clawfleet-allow-lb \
  --allow=tcp:3001,tcp:3002 \
  --target-tags=clawfleet-vm \
  --source-ranges=130.211.0.0/22,35.191.0.0/16

# Allow SSH for maintenance
gcloud compute firewall-rules create clawfleet-allow-ssh \
  --allow=tcp:22 \
  --target-tags=clawfleet-vm \
  --source-ranges=YOUR_IP/32
```

#### 7. Set up HTTPS Load Balancer (optional but recommended)

```bash
# Reserve a static IP
gcloud compute addresses create clawfleet-ip --global

# Create health checks
gcloud compute health-checks create http clawfleet-orchestrator-hc \
  --port=3001 --request-path=/health

gcloud compute health-checks create http clawfleet-dashboard-hc \
  --port=3002 --request-path=/

# Create backend services, URL maps, SSL cert, forwarding rules
# (or use the GCP Console → Load Balancing wizard for simplicity)
```

Point your DNS A records to the static IP:
- `api.clawfleet.dev` → orchestrator (:3001)
- `dashboard.clawfleet.dev` → dashboard (:3002)

#### 8. Update OAuth callback URL

In Google Cloud Console → APIs & Services → Credentials, update the OAuth redirect URI:

```
https://api.clawfleet.dev/oauth/callback
```

Update `.env` (and the Secret Manager secret):

```
GOOGLE_REDIRECT_URI=https://api.clawfleet.dev/oauth/callback
```

#### 9. Redeploy

SSH into the VM and pull new images:

```bash
gcloud compute ssh clawfleet-vm --zone=asia-south1-a

# On the VM:
cd /opt/clawfleet
docker compose pull
docker compose up -d
```

Or trigger a restart by updating the startup script metadata.

### Updating the deployment

```bash
# Rebuild and push a single service
docker build -t $REGISTRY/gateway:latest -f gateway/Dockerfile .
docker push $REGISTRY/gateway:latest

# SSH and restart
gcloud compute ssh clawfleet-vm --zone=asia-south1-a
cd /opt/clawfleet && docker compose pull gateway && docker compose up -d gateway
```

### Backups

```bash
# Snapshot the persistent disk (automated via scheduled snapshots)
gcloud compute disks snapshot clawfleet-vm \
  --zone=asia-south1-a \
  --snapshot-names=clawfleet-backup-$(date +%Y%m%d)
```

---

## Option B: GCE VM + Cloud Run Hybrid

**Effort:** Medium | **Monthly cost:** ~$40–100 | **Code changes:** Dashboard Dockerfile only

Best for: Reducing VM load by offloading the static dashboard to a serverless platform.

### Architecture

```
Internet
   │
   ├── Cloud Run ──→ Dashboard (scales to zero, free tier eligible)
   │
   ├── HTTPS LB ──→ GCE VM
   │                   ├── Gateway (:3000)
   │                   └── Orchestrator (:3001)
   │                          │
   │                   Per-user Runtimes (Docker)
   │
   └── Slack Socket Mode (outbound from VM)
```

### Key differences from Option A

1. **Dashboard on Cloud Run** — zero cost when idle, auto-scales, managed SSL
2. **Smaller VM** — dashboard no longer runs on the VM
3. **CORS config** — dashboard calls orchestrator cross-origin (already handled by existing CORS headers)

### Deployment steps

```bash
# Deploy dashboard to Cloud Run
gcloud run deploy clawfleet-dashboard \
  --image=$REGISTRY/dashboard:latest \
  --platform=managed \
  --region=asia-south1 \
  --allow-unauthenticated \
  --port=80

# Everything else stays on the GCE VM (same as Option A)
```

### Trade-offs

| Pro | Con |
|-----|-----|
| Dashboard scales to zero | Slightly more complex networking |
| Free tier for low traffic | Two deployment targets to manage |
| Managed HTTPS for dashboard | Dashboard ↔ Orchestrator latency (minimal) |

---

## Option C: GKE Autopilot (Production-Grade)

**Effort:** High | **Monthly cost:** ~$100–300 | **Code changes:** Significant

Best for: 50+ users, multi-team deployments, when you need auto-scaling and self-healing.

### Architecture

```
Internet
   │
   ├── GKE Ingress (managed SSL, path-based routing)
   │     ├── /dashboard/* → Dashboard Deployment
   │     └── /api/*       → Orchestrator Deployment
   │
   └── Slack Socket Mode
         └── Gateway Deployment (1 replica)

┌─────────────────────────────────────────────┐
│  GKE Autopilot Cluster                       │
│                                              │
│  Namespace: clawfleet                        │
│  ┌───────────┐  ┌──────────────┐             │
│  │ Gateway   │  │ Orchestrator │             │
│  │ Deployment│  │ Deployment   │             │
│  └───────────┘  └──────┬───────┘             │
│                        │ K8s API             │
│                 ┌──────┴──────┐              │
│                 │  Per-user   │              │
│                 │  Pods       │ (on-demand)  │
│                 └─────────────┘              │
│                                              │
│  Cloud SQL (PostgreSQL) ← replaces SQLite    │
│  GCS Bucket ← workspace persistence         │
└──────────────────────────────────────────────┘
```

### Required code changes

| Change | Scope | Why |
|--------|-------|-----|
| Replace `dockerode` with `@kubernetes/client-node` | `orchestrator/src/services/container.ts` | Spawn per-user Pods instead of Docker containers |
| Replace SQLite with PostgreSQL | `orchestrator/src/db.ts` | Cloud SQL for durability + concurrent access |
| Workspace storage | `runtime/entrypoint.sh`, `container.ts` | Mount GCS FUSE or PersistentVolumeClaims per user |
| Network policies | New Kubernetes manifests | Isolate per-user pods from each other |
| Helm chart or Kustomize | New `deploy/k8s/` directory | Define all Kubernetes resources |

### Kubernetes manifests needed

```
deploy/k8s/
├── namespace.yaml
├── gateway-deployment.yaml
├── gateway-service.yaml
├── orchestrator-deployment.yaml
├── orchestrator-service.yaml
├── orchestrator-rbac.yaml          # ServiceAccount with pod create/delete permissions
├── dashboard-deployment.yaml
├── dashboard-service.yaml
├── ingress.yaml                    # GKE Ingress with managed cert
├── runtime-pod-template.yaml       # Template for per-user pods
├── cloud-sql-proxy-sidecar.yaml
├── network-policy.yaml             # Isolate runtime pods
└── secrets.yaml                    # ExternalSecrets or sealed-secrets
```

### Container service rewrite sketch

```typescript
// orchestrator/src/services/container.ts — K8s version
import * as k8s from '@kubernetes/client-node';

const kc = new k8s.KubeConfig();
kc.loadFromCluster();
const k8sApi = kc.makeApiClient(k8s.CoreV1Api);

export async function ensureRuntime(slackUserId: string): Promise<RuntimeInfo> {
  const podName = `claw-runtime-${slackUserId}`;
  
  try {
    const pod = await k8sApi.readNamespacedPod(podName, 'clawfleet');
    if (pod.body.status?.phase === 'Running') {
      return { /* ... */ endpoint: `http://${podName}.clawfleet.svc:18789` };
    }
  } catch (e: any) {
    if (e.statusCode !== 404) throw e;
  }

  await k8sApi.createNamespacedPod('clawfleet', {
    metadata: { name: podName, labels: { app: 'clawfleet-runtime', user: slackUserId } },
    spec: {
      containers: [{
        name: 'runtime',
        image: 'REGISTRY/runtime:latest',
        env: [
          { name: 'SLACK_USER_ID', value: slackUserId },
          { name: 'ORCHESTRATOR_URL', value: 'http://orchestrator.clawfleet.svc:3001' },
          // ...
        ],
        resources: { limits: { memory: '1Gi', cpu: '1' } },
      }],
    },
  });
  // ...
}
```

### Trade-offs

| Pro | Con |
|-----|-----|
| Auto-scaling, self-healing | Significant code rewrite |
| Pod-level isolation (network policies) | Cloud SQL adds ~$30/mo |
| Rolling updates with zero downtime | K8s learning curve |
| Horizontal scaling of gateway/orchestrator | Over-engineered for < 50 users |

### Migration path from Option A

1. Deploy GKE Autopilot cluster
2. Set up Cloud SQL PostgreSQL + migrate SQLite data
3. Rewrite `container.ts` to use K8s API
4. Create Kubernetes manifests
5. Deploy and validate
6. Switch DNS from GCE LB to GKE Ingress
7. Decommission GCE VM

---

## Comparison Summary

| | Option A: GCE VM | Option B: Hybrid | Option C: GKE |
|---|---|---|---|
| **Deployment effort** | 1 hour | 2 hours | 2–3 days |
| **Code changes** | None | None | Significant |
| **Monthly cost (10 users)** | ~$50 | ~$40 | ~$120 |
| **Monthly cost (50 users)** | ~$200 | ~$180 | ~$250 |
| **Auto-scaling** | Manual VM resize | Dashboard only | Full |
| **High availability** | No | Partial | Yes |
| **Max practical users** | ~50 | ~50 | 500+ |
| **Maintenance** | SSH + docker compose | SSH + gcloud | kubectl |
| **Best for** | Prototype / Pilot | Cost-conscious pilot | Production at scale |

---

## Security Checklist (All Options)

- [ ] All secrets in Secret Manager (never in source control)
- [ ] HTTPS everywhere (managed SSL via Load Balancer or Cloud Run)
- [ ] OAuth redirect URI updated to production domain
- [ ] Firewall rules restrict direct VM access to load balancer IPs only
- [ ] SSH restricted to admin IPs
- [ ] `SLACK_ALLOWLIST` populated with approved user IDs
- [ ] `ADMIN_API_KEY` rotated from development value
- [ ] `TOKEN_ENCRYPTION_KEY` generated with `openssl rand -hex 32`
- [ ] `HMAC_SECRET` generated with `openssl rand -hex 32`
- [ ] Google OAuth app in "production" mode (verified) if serving external users
- [ ] Docker daemon not exposed on any port (socket-only)
- [ ] Automated disk snapshots enabled for backup
