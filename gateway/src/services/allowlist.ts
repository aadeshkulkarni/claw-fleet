import { logger } from '../logger';

const slackAllowlist = new Set<string>();

export function loadAllowlist() {
  const raw = process.env.SLACK_ALLOWLIST || '';
  if (raw) {
    raw.split(',').map(s => s.trim()).filter(Boolean).forEach(id => slackAllowlist.add(id));
    logger.info(`Loaded Slack allowlist: ${slackAllowlist.size} users`);
  } else {
    logger.warn('No SLACK_ALLOWLIST configured — all users allowed (dev mode)');
  }
}

export function isUserAllowed(slackUserId: string): boolean {
  if (slackAllowlist.size === 0) return true; // dev mode: no allowlist = allow all
  return slackAllowlist.has(slackUserId);
}

export function addToAllowlist(slackUserId: string) {
  slackAllowlist.add(slackUserId);
}

export function removeFromAllowlist(slackUserId: string) {
  slackAllowlist.delete(slackUserId);
}

export function getAllowlist(): string[] {
  return Array.from(slackAllowlist);
}
