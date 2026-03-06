import axios from 'axios';
import crypto from 'crypto';
import type { AuditEvent } from '@clawfleet/shared';
import { logger } from '../logger';

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3001';

export async function recordAudit(event: AuditEvent): Promise<void> {
  try {
    await axios.post(`${ORCHESTRATOR_URL}/audit/record`, event, { timeout: 5_000 });
  } catch (err: any) {
    logger.error('Failed to record audit event', { request_id: event.request_id, error: err.message });
  }
}

export function hashInput(input: Record<string, unknown>): string {
  return crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 16);
}

export function hashOutput(output: Record<string, unknown> | null): string | null {
  if (!output) return null;
  return crypto.createHash('sha256').update(JSON.stringify(output)).digest('hex').slice(0, 16);
}
