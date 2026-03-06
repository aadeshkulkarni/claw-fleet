// ── Tool Request: Gateway → Runtime ──

export interface ToolRequest {
  request_id: string;
  slack_user_id: string;
  tool_name: ToolName;
  tool_input: Record<string, unknown>;
  issued_at: string; // ISO 8601
  expires_at: string; // ISO 8601
  signature: string; // HMAC-SHA256
}

// ── Tool Response: Runtime → Gateway ──

export interface ToolResponse {
  request_id: string;
  ok: boolean;
  result: Record<string, unknown> | null;
  error: string | null;
}

// ── Audit Event ──

export interface AuditEvent {
  timestamp: string;
  request_id: string;
  slack_user_id: string;
  runtime_id: string;
  tool_name: string;
  decision: 'allow' | 'deny';
  reason: string;
  input_hash: string;
  output_hash: string | null;
  status: 'success' | 'error' | 'denied';
  latency_ms: number;
  error_message?: string;
}

// ── Runtime Info ──

export interface RuntimeInfo {
  slack_user_id: string;
  runtime_id: string;
  status: 'running' | 'stopped' | 'starting' | 'error';
  endpoint: string;
  started_at: string | null;
}

// ── Token Lease ──

export interface TokenLeaseRequest {
  slack_user_id: string;
  scopes: string[];
}

export interface TokenLease {
  lease_jwt: string;
  expires_at: string;
}

// ── Tool Definitions ──

export type ToolName = 'draft_email' | 'calendar_freebusy';

export interface DraftEmailInput {
  prompt_context: string;
  recipient: string;
  tone?: string;
  bullets?: string[];
  constraints?: string;
}

export interface DraftEmailOutput {
  subject: string;
  body: string;
  optional_variants?: string[];
}

export interface CalendarFreeBusyInput {
  start_iso: string;
  end_iso: string;
  timezone: string;
}

export interface CalendarFreeBusyOutput {
  status: 'free' | 'busy';
  busy_blocks: Array<{ start: string; end: string }>;
  suggested_slots: Array<{ start: string; end: string }>;
}

// ── Kill Switch ──

export interface KillSwitchState {
  global_kill: boolean;
  disabled_users: string[]; // slack_user_ids
}

// ── Policy ──

export interface PolicyRule {
  slack_user_id: string;
  allowed_tools: ToolName[];
}
