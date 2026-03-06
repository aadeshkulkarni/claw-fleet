# ClawFleet

Per-employee isolated AI runtime platform. Each employee gets a dedicated Docker container that executes AI tools (email drafting, calendar checks) with full audit logging, policy enforcement, and kill switch controls.

## Architecture

```
Slack DM → Gateway (routing + policy) → Orchestrator (lifecycle + tokens + audit)
                                              ↓
                                     Per-User Runtime Container → Google APIs
                                              ↓
                                         back to Slack
```

| Service | Port | Purpose |
|---------|------|---------|
| Gateway | 3000 | Slack integration, intent classification, policy enforcement, tool dispatch |
| Orchestrator | 3001 | Container lifecycle, token leasing, audit logging, admin controls |
| Runtime | 4000 | Per-user container with tool execution (draft_email, calendar_freebusy) |

## Prerequisites

- **Node.js** >= 20
- **pnpm** >= 9
- **Docker** (Docker Desktop or Docker Engine)
- A **Slack App** with Socket Mode enabled
- A **Google Cloud** project with OAuth 2.0 credentials (for calendar access)
- An **OpenAI API key** (for email drafting)

## Quick Start

### 1. Clone and install

```bash
git clone <repo-url> clawfleet
cd clawfleet
pnpm install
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
| `HMAC_SECRET` | Shared secret for request signing between services |
| `TOKEN_ENCRYPTION_KEY` | 32-byte hex string for encrypting stored tokens |
| `OPENAI_API_KEY` | OpenAI API key for email drafting |
| `ADMIN_API_KEY` | API key for admin endpoints |
| `SLACK_ALLOWLIST` | Comma-separated Slack user IDs (empty = allow all in dev) |

### 3. Build

```bash
pnpm build
```

### 4. Run locally (development)

Run each service in a separate terminal:

```bash
pnpm dev:orchestrator
pnpm dev:gateway
pnpm dev:runtime    # For testing without Docker
```

### 5. Run with Docker Compose

```bash
docker compose up --build
```

This starts the gateway, orchestrator, and a test runtime container. In production, the orchestrator dynamically creates per-user runtime containers.

### 6. Verify health

```bash
curl http://localhost:3000/health   # Gateway
curl http://localhost:3001/health   # Orchestrator
curl http://localhost:4000/health   # Runtime (test instance)
```

## Slack App Setup

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and create a new app
2. Enable **Socket Mode** (generate an App-Level Token with `connections:write` scope)
3. Add **Bot Token Scopes**: `chat:write`, `im:history`, `im:read`, `im:write`
4. Enable **Event Subscriptions** → Subscribe to bot events: `message.im`
5. Install the app to your workspace
6. Copy tokens to your `.env` file

## Google OAuth Setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com)
2. Enable the **Google Calendar API**
3. Create **OAuth 2.0 credentials** (Web application)
4. Set redirect URI to `http://localhost:3001/oauth/callback`
5. Copy Client ID and Client Secret to `.env`
6. Users connect via: `http://localhost:3001/connect?user=SLACK_USER_ID`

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
| GET | `/oauth/connect?user=ID` | Initiate Google OAuth flow |
| GET | `/oauth/callback` | OAuth callback handler |
| POST | `/oauth/disconnect` | Revoke user's Google connection |
| GET | `/audit/events` | Query audit log (filterable by user) |
| GET | `/admin/kill-switch` | Get kill switch state |
| POST | `/admin/kill-switch/global` | Toggle global kill switch |
| POST | `/admin/kill-switch/user/disable` | Disable a specific user |
| POST | `/admin/kill-switch/user/enable` | Re-enable a specific user |

Admin endpoints require `X-Admin-Key` header matching `ADMIN_API_KEY`.

### Runtime (per-user container)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| POST | `/tools/draft_email` | Generate email draft via LLM |
| POST | `/tools/calendar_freebusy` | Check calendar availability |

Tool endpoints require valid HMAC signatures from the gateway.

## Isolation Model

Each employee gets a unique Docker container:
- Container name: `claw-runtime-<slack_user_id>`
- Separate writable mount: `./data/workspaces/<slack_user_id>/ → /workspace`
- Resource limits: 256MB memory, 0.5 CPU
- Containers are created on-demand and destroyed on stop

### Verification Checklist

1. **Filesystem**: Write `/workspace/a.txt` in User A container; verify absent in User B
2. **Token**: A connected, B not → A calendar works, B fails; Connect B → A cannot read B's data
3. **Process**: Kill A container → B unaffected; A restarts on next request
4. **Kill switch**: Global kill stops all containers and blocks tool calls
5. **Spoofing**: Call runtime with invalid signature → rejected

## Security

- **Policy allowlist**: Only `draft_email` and `calendar_freebusy` tools are permitted (fail-closed)
- **HMAC signing**: All gateway→runtime requests are signed and verified
- **Request expiry**: Tool requests expire after 30 seconds
- **Token encryption**: Google tokens are encrypted at rest (AES-256-CBC)
- **Token leasing**: Short-lived JWT leases (5 min TTL) for Google API access
- **Audit logging**: Every tool call is logged with decision, hashes, and latency
- **Rate limiting**: Per-user requests/minute and per-tool cooldown
- **Kill switches**: Per-user and global

## Project Structure

```
clawfleet/
├── gateway/              # Slack integration + tool dispatch
│   └── src/
│       ├── handlers/     # DM message handler
│       ├── routes/       # Health endpoint
│       └── services/     # Policy, dispatch, intent, rate limiting, allowlist
├── orchestrator/         # Container lifecycle + admin
│   └── src/
│       ├── routes/       # Runtime, token, admin, audit, OAuth endpoints
│       └── services/     # Container mgmt, token leasing, kill switch
├── runtime/              # Per-user tool execution
│   └── src/
│       ├── middleware/    # HMAC signature verification
│       ├── routes/       # Health + tool endpoints
│       └── tools/        # draft_email, calendar_freebusy implementations
├── shared/               # Shared TypeScript types + constants
├── data/                 # Persistent data (SQLite DB, user workspaces)
├── docker-compose.yml    # Local development setup
└── .env.example          # Environment template
```

## License

Private — All rights reserved.
