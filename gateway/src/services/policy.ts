import axios from 'axios';
import { logger } from '../logger';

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

export function isGlobalKillActive(): boolean {
  return globalKillEnabled;
}

export function isUserDisabled(slackUserId: string): boolean {
  return disabledUsers.has(slackUserId);
}
