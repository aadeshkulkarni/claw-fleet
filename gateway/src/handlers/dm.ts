import { v4 as uuid } from 'uuid';
import axios from 'axios';
import { logger } from '../logger';
import { dispatchTool } from '../services/dispatch';
import { checkPolicy, syncKillSwitchFromOrchestrator } from '../services/policy';
import { classifyIntent } from '../services/intent';
import { checkRateLimit, checkToolCooldown } from '../services/rate-limit';
import { isUserAllowed } from '../services/allowlist';
import { recordAudit, hashInput, hashOutput } from '../services/audit';
import { connectBlocks, connectNudgeBlocks, getConnectUrl } from '../services/connect';
import { RUNTIME_CONTAINER_PREFIX, type ToolName } from '@clawfleet/shared';

export interface SlackResponse {
  text: string;
  blocks?: any[];
}

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3001';

export async function handleDirectMessage(
  slackUserId: string,
  text: string,
  _client: unknown
): Promise<SlackResponse> {
  logger.info(`Processing DM for user ${slackUserId}`);

  await syncKillSwitchFromOrchestrator().catch(() => {});

  if (!isUserAllowed(slackUserId)) {
    logger.warn(`User ${slackUserId} not in allowlist`);
    return { text: 'You are not authorized to use this bot. Contact your IT admin.' };
  }

  const rateCheck = checkRateLimit(slackUserId);
  if (!rateCheck.allowed) {
    return { text: rateCheck.reason };
  }

  const intent = classifyIntent(text);

  if (intent.special === 'connect') {
    return {
      text: 'Connect your Google account',
      blocks: connectBlocks(slackUserId),
    };
  }

  if (intent.special === 'disconnect') {
    try {
      await axios.post(`${ORCHESTRATOR_URL}/oauth/disconnect`, { slack_user_id: slackUserId });
      return { text: 'Your Google account has been disconnected. Calendar features will use mock data until you reconnect.' };
    } catch {
      return { text: 'Failed to disconnect. You may not have a connected account.' };
    }
  }

  if (intent.special === 'status') {
    const connectUrl = getConnectUrl(slackUserId);
    return {
      text: `Your Slack ID: \`${slackUserId}\`\nGoogle: Check if connected by trying a calendar query.\n\n<${connectUrl}|Connect Google Account>`,
    };
  }

  if (!intent.tool_name) {
    const connectUrl = getConnectUrl(slackUserId);
    return {
      text: `Hi! I can help you with:\n• *Draft an email* — tell me who it's for and what to say\n• *Check calendar* — ask about your availability\n• *Connect Google* — link your Google account for real calendar data\n\nWhat would you like to do?`,
    };
  }

  const requestId = uuid();
  const runtimeId = `${RUNTIME_CONTAINER_PREFIX}${slackUserId}`;
  const startTime = Date.now();

  const cooldownCheck = checkToolCooldown(slackUserId, intent.tool_name);
  if (!cooldownCheck.allowed) {
    return { text: cooldownCheck.reason };
  }

  const policyResult = checkPolicy(slackUserId, intent.tool_name);
  if (!policyResult.allowed) {
    await recordAudit({
      timestamp: new Date().toISOString(),
      request_id: requestId,
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      tool_name: intent.tool_name,
      decision: 'deny',
      reason: policyResult.reason,
      input_hash: hashInput(intent.tool_input),
      output_hash: null,
      status: 'denied',
      latency_ms: Date.now() - startTime,
    });
    return { text: `Sorry, that action is not permitted: ${policyResult.reason}` };
  }

  try {
    const result = await dispatchTool(slackUserId, intent.tool_name, intent.tool_input);

    await recordAudit({
      timestamp: new Date().toISOString(),
      request_id: requestId,
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      tool_name: intent.tool_name,
      decision: 'allow',
      reason: 'policy_ok',
      input_hash: hashInput(intent.tool_input),
      output_hash: hashOutput(result),
      status: 'success',
      latency_ms: Date.now() - startTime,
    });

    return formatToolResult(slackUserId, intent.tool_name, result);
  } catch (err: any) {
    logger.error(`Tool dispatch failed for ${slackUserId}`, err);

    await recordAudit({
      timestamp: new Date().toISOString(),
      request_id: requestId,
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      tool_name: intent.tool_name,
      decision: 'allow',
      reason: 'policy_ok',
      input_hash: hashInput(intent.tool_input),
      output_hash: null,
      status: 'error',
      latency_ms: Date.now() - startTime,
      error_message: err.message,
    });

    return { text: `Tool execution failed: ${err.message}` };
  }
}

function formatToolResult(slackUserId: string, toolName: ToolName, result: Record<string, unknown>): SlackResponse {
  if (toolName === 'draft_email') {
    return { text: `*Draft Email*\n\n*Subject:* ${result.subject}\n\n${result.body}` };
  }

  if (toolName === 'calendar_freebusy') {
    const status = result.status as string;
    const busyBlocks = result.busy_blocks as Array<{ start: string; end: string }>;
    const isMockData = !!result._mock;

    let msg = `*Calendar:* You are *${status}*`;
    if (busyBlocks?.length) {
      msg += '\n\nBusy blocks:';
      for (const b of busyBlocks) {
        msg += `\n• ${b.start} – ${b.end}`;
      }
    }

    if (isMockData) {
      return {
        text: msg,
        blocks: [
          { type: 'section', text: { type: 'mrkdwn', text: msg } },
          ...connectNudgeBlocks(slackUserId),
        ],
      };
    }

    return { text: msg };
  }

  return { text: JSON.stringify(result, null, 2) };
}
