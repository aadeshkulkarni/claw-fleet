import type { KillSwitchState } from '@clawfleet/shared';

let globalKill = false;
const disabledUsers = new Set<string>();

export function getKillSwitchState(): KillSwitchState {
  return {
    global_kill: globalKill,
    disabled_users: Array.from(disabledUsers),
  };
}

export function setGlobalKill(enabled: boolean) {
  globalKill = enabled;
}

export function disableUser(slackUserId: string) {
  disabledUsers.add(slackUserId);
}

export function enableUser(slackUserId: string) {
  disabledUsers.delete(slackUserId);
}

export function isUserDisabled(slackUserId: string): boolean {
  return disabledUsers.has(slackUserId);
}

export function isGlobalKillActive(): boolean {
  return globalKill;
}
