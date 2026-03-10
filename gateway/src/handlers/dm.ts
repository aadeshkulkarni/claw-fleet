import { v4 as uuid } from 'uuid';
import axios from 'axios';
import { logger } from '../logger';
import { dispatchMessage } from '../services/dispatch';
import { syncKillSwitchFromOrchestrator, isGlobalKillActive, isUserDisabled } from '../services/policy';
import { classifySpecialIntent } from '../services/intent';
import { checkRateLimit } from '../services/rate-limit';
import { isUserAllowed } from '../services/allowlist';
import { recordAudit, hashInput, hashOutput } from '../services/audit';
import { connectBlocks, connectNudgeBlocks, getConnectUrl } from '../services/connect';
import { setPending } from '../services/pending';
import { RUNTIME_CONTAINER_PREFIX } from '@clawfleet/shared';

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

  if (isGlobalKillActive()) {
    logger.warn(`Global kill switch active — blocking ${slackUserId}`);
    return { text: 'The system is temporarily unavailable. Please contact your IT admin.' };
  }

  if (isUserDisabled(slackUserId)) {
    logger.warn(`User ${slackUserId} is disabled — blocking`);
    return { text: 'Your access has been disabled by an administrator. Please contact your IT admin.' };
  }

  const rateCheck = checkRateLimit(slackUserId);
  if (!rateCheck.allowed) {
    return { text: rateCheck.reason };
  }

  const special = classifySpecialIntent(text);

  if (special === 'connect') {
    return {
      text: 'Connect your Google account',
      blocks: connectBlocks(slackUserId),
    };
  }

  if (special === 'disconnect') {
    try {
      await axios.post(`${ORCHESTRATOR_URL}/oauth/disconnect`, { slack_user_id: slackUserId });
      return { text: 'Your Google account has been disconnected.' };
    } catch {
      return { text: 'Failed to disconnect. You may not have a connected account.' };
    }
  }

  if (special === 'status') {
    const connectUrl = getConnectUrl(slackUserId);
    return {
      text: `Your Slack ID: \`${slackUserId}\`\n<${connectUrl}|Connect Google Account>`,
    };
  }

  const requestId = uuid();
  const runtimeId = `${RUNTIME_CONTAINER_PREFIX}${slackUserId}`;
  const startTime = Date.now();

  try {
    const agentResponse = await dispatchMessage(slackUserId, text);

    await recordAudit({
      timestamp: new Date().toISOString(),
      request_id: requestId,
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      tool_name: 'openclaw_agent',
      decision: 'allow',
      reason: 'policy_ok',
      input_hash: hashInput({ text }),
      output_hash: hashOutput({ text: agentResponse }),
      status: 'success',
      latency_ms: Date.now() - startTime,
    });

    if (agentResponse.includes('not connected') || agentResponse.includes('mock data')) {
      setPending(slackUserId, text);
      logger.info(`Stored pending request for ${slackUserId} (will replay after OAuth)`);

      return {
        text: agentResponse,
        blocks: [
          { type: 'section', text: { type: 'mrkdwn', text: agentResponse } },
          ...connectNudgeBlocks(slackUserId),
        ],
      };
    }

    return { text: agentResponse };
  } catch (err: any) {
    logger.error(`OpenClaw dispatch failed for ${slackUserId}`, err);

    await recordAudit({
      timestamp: new Date().toISOString(),
      request_id: requestId,
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      tool_name: 'openclaw_agent',
      decision: 'allow',
      reason: 'policy_ok',
      input_hash: hashInput({ text }),
      output_hash: null,
      status: 'error',
      latency_ms: Date.now() - startTime,
      error_message: err.message,
    });

    return { text: `Something went wrong: ${err.message}` };
  }
}
