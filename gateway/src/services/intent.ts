import type { ToolName } from '@clawfleet/shared';

export type SpecialIntent = 'connect' | 'disconnect' | 'status';

interface IntentResult {
  tool_name: ToolName | null;
  special: SpecialIntent | null;
  tool_input: Record<string, unknown>;
}

export function classifyIntent(text: string): IntentResult {
  const lower = text.toLowerCase().trim();

  if (lower.match(/\b(connect|link|setup|authorize)\s*(google|account|calendar)?/i) && !lower.match(/\b(email|draft|busy|free)\b/)) {
    return { tool_name: null, special: 'connect', tool_input: {} };
  }

  if (lower.match(/\b(disconnect|unlink|revoke)\b/)) {
    return { tool_name: null, special: 'disconnect', tool_input: {} };
  }

  if (lower.match(/^(status|whoami|who am i)$/)) {
    return { tool_name: null, special: 'status', tool_input: {} };
  }

  if (lower.match(/\b(email|draft|compose|write|send)\b/)) {
    return {
      tool_name: 'draft_email',
      special: null,
      tool_input: { prompt_context: text },
    };
  }

  if (lower.match(/\b(calendar|free|busy|avail|schedule|meeting|slot)\b/)) {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    return {
      tool_name: 'calendar_freebusy',
      special: null,
      tool_input: {
        prompt_context: text,
        start_iso: startOfDay.toISOString(),
        end_iso: endOfDay.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      },
    };
  }

  return { tool_name: null, special: null, tool_input: {} };
}
