# ClawFleet

Per-employee isolated AI runtime platform built by **Ayrin Digital**. Each employee gets a dedicated Docker container running an [OpenClaw](https://openclaw.dev) AI agent connected to their Google Workspace, with full audit logging, policy enforcement, and kill switch controls.

## Architecture

```
Slack DM → Gateway (routing + policy) → Orchestrator (lifecycle + tokens + audit)
                                              ↓
                                     Per-User OpenClaw Container → Google APIs
                                              ↓
                                         back to Slack
```

| Service | Port | Purpose |
|---------|------|---------|
| Gateway | 3000 | Slack integration, intent classification, policy enforcement, message dispatch |
| Orchestrator | 3001 | Container lifecycle, token leasing, audit logging, admin controls, OAuth |
| Dashboard | 3002 | React admin UI — runtimes, user management, audit logs |
| Runtime | 18789 | Per-user OpenClaw container with Google Calendar + Gmail tools |

## Prerequisites

- **Node.js** >= 20
- **pnpm** >= 9
- **Docker** (Docker Desktop or Docker Engine)
- A **Slack App** with Socket Mode enabled
- A **Google Cloud** project with OAuth 2.0 credentials (Calendar API + Gmail API enabled)
- An **OpenAI API key** (used by OpenClaw for LLM inference)

## Quick Start

### 1. Clone and install

```bash
git clone <repo-url> clawfleet
cd clawfleet
pnpm install
cd dashboard && npm install && cd ..
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your actual credentials
```

Required environment variables:

| Variable | Description |
|----------|-------------|
| `SLACK_BOT_TOKEN` | Slack Bot User OAuth Token (`xoxb-...`) |
| `SLACK_APP_TOKEN` | Slack App-Level Token (`xapp-...`) |
| `SLACK_SIGNING_SECRET` | Slack app signing secret |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 client secret |
| `GOOGLE_REDIRECT_URI` | OAuth callback URL (default: `http://localhost:3001/oauth/callback`) |
| `HMAC_SECRET` | Shared secret for service auth + OpenClaw bearer token |
| `TOKEN_ENCRYPTION_KEY` | 32-byte hex string for encrypting stored tokens |
| `OPENAI_API_KEY` | OpenAI API key (used by OpenClaw runtimes) |
| `ADMIN_API_KEY` | API key for admin dashboard endpoints |
| `SLACK_ALLOWLIST` | Comma-separated Slack user IDs (empty = allow all in dev) |

### 3. Build

```bash
pnpm build
```

### 4. Run with Docker Compose

```bash
docker compose up --build
```

This starts the gateway, orchestrator, dashboard, and a test runtime container. In production, the orchestrator dynamically creates per-user OpenClaw runtime containers on first message.

### 5. Verify health

```bash
curl http://localhost:3000/health   # Gateway
curl http://localhost:3001/health   # Orchestrator
```

### 6. Access the admin dashboard

Open `http://localhost:3002` and enter your `ADMIN_API_KEY` to authenticate.

## Slack App Setup

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and create a new app
2. Enable **Socket Mode** (generate an App-Level Token with `connections:write` scope)
3. Add **Bot Token Scopes**: `chat:write`, `im:history`, `im:read`, `im:write`, `users:read`
4. Enable **Event Subscriptions** → Subscribe to bot events: `message.im`
5. Enable **Interactivity & Shortcuts** (for button actions)
6. Install the app to your workspace
7. Copy tokens to your `.env` file

## Google OAuth Setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com)
2. Enable the **Google Calendar API** and **Gmail API**
3. Create **OAuth 2.0 credentials** (Web application)
4. Set redirect URI to `http://localhost:3001/oauth/callback`
5. Copy Client ID and Client Secret to `.env`
6. Users connect via Slack — type **connect** in a DM with the bot

## How It Works

1. **User DMs the Slack bot** — the gateway classifies the intent
2. **Special intents** (`connect`, `disconnect`, `status`) are handled directly by the gateway
3. **All other messages** are forwarded to the user's OpenClaw runtime container
4. The orchestrator **creates a container on-demand** if one doesn't exist (cold start ~30s)
5. OpenClaw processes the message using its LLM agent with registered tools:
   - `calendar_freebusy` — fetches Google Calendar events via the Events API
   - `draft_email` — creates a real Gmail draft in the user's mailbox
6. Tools acquire Google API access via **short-lived token leases** from the orchestrator
7. The response is sent back to Slack, and the interaction is **audit-logged**

## API Reference

### Orchestrator

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/runtime/ensure` | Start/ensure user's runtime container |
| POST | `/runtime/stop` | Stop a user's runtime container |
| POST | `/runtime/stop-all` | Stop all runtime containers |
| GET | `/runtime/status` | List all runtime containers |
| POST | `/token/lease` | Create a short-lived token lease |
| POST | `/token/exchange` | Exchange lease for Google access token |
| GET | `/connect?user=ID` | Initiate Google OAuth flow |
| GET | `/oauth/callback` | OAuth callback handler |
| POST | `/oauth/disconnect` | Revoke user's Google connection |
| GET | `/audit/events` | Query audit log (filterable by user) |
| GET | `/admin/kill-switch` | Get kill switch state |
| POST | `/admin/kill-switch/global` | Toggle global kill switch |
| POST | `/admin/kill-switch/user/disable` | Disable a specific user |
| POST | `/admin/kill-switch/user/enable` | Re-enable a specific user |
| GET | `/admin/users` | List all users with status |

Admin endpoints require `X-Admin-Key` header matching `ADMIN_API_KEY`.

## Isolation Model

Each employee gets a unique Docker container:
- Container name: `claw-runtime-<slack_user_id>`
- Separate writable mount: `./data/workspaces/<slack_user_id>/ → /workspace`
- Resource limits: 1024MB memory, 1.0 CPU
- Containers are created on-demand and destroyed on stop
- All containers are labelled under the `clawfleet` Docker Compose project

## Security

- **Per-user isolation**: Each user runs in a separate container with dedicated workspace
- **Token encryption**: Google tokens are encrypted at rest (AES-256-CBC)
- **Token leasing**: Short-lived JWT leases (5 min TTL) for Google API access
- **Audit logging**: Every interaction is logged with decision, hashes, and latency
- **Rate limiting**: Per-user requests/minute limit
- **Kill switches**: Per-user and global emergency halt
- **User allowlist**: Optional Slack user ID allowlist for access control
- **Bearer auth**: OpenClaw HTTP API secured with bearer token

## Project Structure

```
clawfleet/
├── gateway/              # Slack integration + message dispatch
│   └── src/
│       ├── handlers/     # DM message handler
│       ├── routes/       # Health endpoint
│       └── services/     # Policy, dispatch, intent, rate limiting, allowlist, audit
├── orchestrator/         # Container lifecycle + admin
│   └── src/
│       ├── routes/       # Runtime, token, admin, audit, OAuth endpoints
│       └── services/     # Container mgmt, token leasing, kill switch
├── runtime/              # Per-user OpenClaw AI runtime (Docker image)
│   ├── openclaw-plugin/  # Custom tools: draft_email, calendar_freebusy
│   ├── workspace/        # AGENTS.md template (agent persona + instructions)
│   ├── entrypoint.sh     # Dynamic config injection at startup
│   └── Dockerfile
├── dashboard/            # React admin dashboard (Vite + Tailwind + glassmorphism)
│   └── src/
│       ├── App.tsx       # Main dashboard with runtimes, members, audit panels
│       └── api.ts        # Orchestrator API client
├── shared/               # Shared TypeScript types + constants
├── data/                 # Persistent data (SQLite DB, user workspaces) — git-ignored
├── docker-compose.yml    # Full stack: gateway, orchestrator, dashboard, test runtime
└── .env.example          # Environment template
```

## License

Private — All rights reserved.
