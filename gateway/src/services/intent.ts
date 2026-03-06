export type SpecialIntent = 'connect' | 'disconnect' | 'status' | null;

/**
 * Detect only non-tool "special" intents that the gateway handles directly
 * (before forwarding to OpenClaw). All actual tool intent classification
 * is now handled by OpenClaw's LLM agent.
 */
export function classifySpecialIntent(text: string): SpecialIntent {
  const lower = text.toLowerCase().trim();

  if (
    lower.match(/\b(connect|link|setup|authorize)\s*(google|account|calendar)?/i) &&
    !lower.match(/\b(email|draft|busy|free)\b/)
  ) {
    return 'connect';
  }

  if (lower.match(/\b(disconnect|unlink|revoke)\b/)) {
    return 'disconnect';
  }

  if (lower.match(/^(status|whoami|who am i)$/)) {
    return 'status';
  }

  return null;
}
