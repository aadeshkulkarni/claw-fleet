import axios from 'axios';
import { logger } from '../logger';

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3001';
const AUTH_TOKEN = process.env.HMAC_SECRET || 'dev-secret';
const RESPONSE_TIMEOUT_MS = 90_000;
const READY_POLL_INTERVAL_MS = 2_000;
const READY_MAX_WAIT_MS = 120_000;

/**
 * Send a user message to the per-user OpenClaw runtime via its HTTP Responses
 * API and return the agent's text reply.
 */
export async function dispatchMessage(
  slackUserId: string,
  text: string
): Promise<string> {
  const ensureRes = await axios.post(`${ORCHESTRATOR_URL}/runtime/ensure`, {
    slack_user_id: slackUserId,
  });
  const { endpoint } = ensureRes.data as { endpoint: string };

  logger.info(`Dispatching to OpenClaw at ${endpoint} for ${slackUserId}`);

  await waitForReady(endpoint);

  try {
    const res = await axios.post(
      `${endpoint}/v1/responses`,
      {
        model: 'openclaw',
        input: text,
      },
      {
        headers: {
          Authorization: `Bearer ${AUTH_TOKEN}`,
          'Content-Type': 'application/json',
          'x-openclaw-agent-id': 'main',
        },
        timeout: RESPONSE_TIMEOUT_MS,
      }
    );

    return extractText(res.data);
  } catch (err: any) {
    if (err.response) {
      const status = err.response.status;
      const body =
        typeof err.response.data === 'string'
          ? err.response.data
          : JSON.stringify(err.response.data);
      throw new Error(`OpenClaw HTTP ${status}: ${body}`);
    }
    throw err;
  }
}

/**
 * Parse the OpenResponses-compatible response into plain text.
 */
function extractText(data: any): string {
  if (data.output && Array.isArray(data.output)) {
    const parts = data.output
      .filter((item: any) => item.type === 'message')
      .flatMap((item: any) => item.content || [])
      .filter((c: any) => c.type === 'output_text')
      .map((c: any) => c.text);
    if (parts.length > 0) return parts.join('\n');
  }

  if (typeof data.text === 'string') return data.text;
  if (typeof data.content === 'string') return data.content;

  logger.warn('Unexpected OpenClaw response shape', { data });
  return '(no response)';
}

/**
 * Poll the OpenClaw HTTP endpoint until the gateway is accepting requests.
 * OpenClaw takes ~20-30s to boot; this prevents ECONNREFUSED on first request.
 */
async function waitForReady(endpoint: string): Promise<void> {
  const deadline = Date.now() + READY_MAX_WAIT_MS;

  while (Date.now() < deadline) {
    try {
      await axios.get(endpoint, { timeout: 3_000 });
      return;
    } catch (err: any) {
      if (err.response) return;
    }
    logger.debug(
      `OpenClaw not ready at ${endpoint}, retrying in ${READY_POLL_INTERVAL_MS}ms...`
    );
    await sleep(READY_POLL_INTERVAL_MS);
  }

  throw new Error(
    `OpenClaw at ${endpoint} did not become ready within ${READY_MAX_WAIT_MS / 1000}s`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
