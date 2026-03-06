import { logger } from '../logger';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const userLimits = new Map<string, RateLimitEntry>();
const toolCooldowns = new Map<string, number>(); // key: userId:toolName -> next allowed timestamp

const MAX_REQUESTS_PER_MINUTE = parseInt(process.env.RATE_LIMIT_RPM || '20', 10);
const TOOL_COOLDOWN_MS = parseInt(process.env.TOOL_COOLDOWN_MS || '2000', 10);

export function checkRateLimit(slackUserId: string): { allowed: boolean; reason: string } {
  const now = Date.now();
  const entry = userLimits.get(slackUserId);

  if (!entry || now > entry.resetAt) {
    userLimits.set(slackUserId, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, reason: 'ok' };
  }

  if (entry.count >= MAX_REQUESTS_PER_MINUTE) {
    logger.warn(`Rate limit exceeded for ${slackUserId}: ${entry.count}/${MAX_REQUESTS_PER_MINUTE} per minute`);
    return { allowed: false, reason: `Rate limit exceeded (${MAX_REQUESTS_PER_MINUTE}/min). Try again in ${Math.ceil((entry.resetAt - now) / 1000)}s.` };
  }

  entry.count++;
  return { allowed: true, reason: 'ok' };
}

export function checkToolCooldown(slackUserId: string, toolName: string): { allowed: boolean; reason: string } {
  const key = `${slackUserId}:${toolName}`;
  const now = Date.now();
  const nextAllowed = toolCooldowns.get(key);

  if (nextAllowed && now < nextAllowed) {
    const waitMs = nextAllowed - now;
    logger.warn(`Tool cooldown active for ${key}: ${waitMs}ms remaining`);
    return { allowed: false, reason: `Please wait ${Math.ceil(waitMs / 1000)}s before using ${toolName} again.` };
  }

  toolCooldowns.set(key, now + TOOL_COOLDOWN_MS);
  return { allowed: true, reason: 'ok' };
}
