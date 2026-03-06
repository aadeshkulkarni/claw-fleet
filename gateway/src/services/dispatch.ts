import axios from 'axios';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';
import type { ToolName, ToolRequest, ToolResponse } from '@clawfleet/shared';
import { logger } from '../logger';

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3001';
const HMAC_SECRET = process.env.HMAC_SECRET || 'dev-secret';

export async function dispatchTool(
  slackUserId: string,
  toolName: ToolName,
  toolInput: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const ensureRes = await axios.post(`${ORCHESTRATOR_URL}/runtime/ensure`, {
    slack_user_id: slackUserId,
  });
  const { endpoint } = ensureRes.data;

  const requestId = uuid();
  const issuedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 30_000).toISOString();

  const payload: Omit<ToolRequest, 'signature'> = {
    request_id: requestId,
    slack_user_id: slackUserId,
    tool_name: toolName,
    tool_input: toolInput,
    issued_at: issuedAt,
    expires_at: expiresAt,
  };

  const signature = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(JSON.stringify(payload))
    .digest('hex');

  const toolRequest: ToolRequest = { ...payload, signature };

  logger.info(`Dispatching ${toolName} to ${endpoint} for ${slackUserId} [${requestId}]`);

  const toolRes = await axios.post<ToolResponse>(`${endpoint}/tools/${toolName}`, toolRequest, {
    timeout: 30_000,
  });

  if (!toolRes.data.ok) {
    throw new Error(toolRes.data.error || 'Tool execution failed');
  }

  return toolRes.data.result || {};
}
