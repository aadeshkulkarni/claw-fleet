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
  if (slackAllowlist.size === 0) return true;
  return slackAllowlist.has(slackUserId);
}
