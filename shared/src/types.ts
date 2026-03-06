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

export interface TokenLease {
  lease_jwt: string;
  expires_at: string;
}

// ── Kill Switch ──

export interface KillSwitchState {
  global_kill: boolean;
  disabled_users: string[];
}
