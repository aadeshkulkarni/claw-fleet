import axios from 'axios';
import { ALLOWED_TOOLS, type ToolName } from '@clawfleet/shared';
import { logger } from '../logger';

interface PolicyCheck {
  allowed: boolean;
  reason: string;
}

let globalKillEnabled = false;
const disabledUsers = new Set<string>();

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3001';

export async function syncKillSwitchFromOrchestrator(): Promise<void> {
  try {
    const res = await axios.get(`${ORCHESTRATOR_URL}/admin/kill-switch-state`, { timeout: 2_000 });
    const state = res.data;
    globalKillEnabled = state.global_kill;
    disabledUsers.clear();
    for (const uid of state.disabled_users || []) {
      disabledUsers.add(uid);
    }
  } catch {
    logger.debug('Could not sync kill switch from orchestrator');
  }
}

export function checkPolicy(slackUserId: string, toolName: ToolName): PolicyCheck {
  if (globalKillEnabled) {
    logger.warn(`Global kill switch active — denying ${toolName} for ${slackUserId}`);
    return { allowed: false, reason: 'global_kill_active' };
  }

  if (disabledUsers.has(slackUserId)) {
    logger.warn(`User ${slackUserId} is disabled — denying ${toolName}`);
    return { allowed: false, reason: 'user_disabled' };
  }

  if (!ALLOWED_TOOLS.includes(toolName)) {
    logger.warn(`Tool ${toolName} not in allowlist — denying for ${slackUserId}`);
    return { allowed: false, reason: 'tool_not_allowed' };
  }

  return { allowed: true, reason: 'policy_ok' };
}

export function setGlobalKill(enabled: boolean) {
  globalKillEnabled = enabled;
}

export function disableUser(slackUserId: string) {
  disabledUsers.add(slackUserId);
}

export function enableUser(slackUserId: string) {
  disabledUsers.delete(slackUserId);
}

export function isGlobalKillActive(): boolean {
  return globalKillEnabled;
}
