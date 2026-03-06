import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
dotenv.config(); // fallback: .env in cwd (for Docker)

import { createApp } from './app';
import { createSlackBot } from './slack';
import { logger } from './logger';
import { loadAllowlist } from './services/allowlist';
import { PORTS } from '@clawfleet/shared';

const PORT = parseInt(process.env.GATEWAY_PORT || String(PORTS.GATEWAY), 10);

async function main() {
  loadAllowlist();

  const app = createApp();

  app.listen(PORT, () => {
    logger.info(`Gateway listening on port ${PORT}`);
  });

  if (process.env.SLACK_BOT_TOKEN && process.env.SLACK_APP_TOKEN) {
    const bolt = await createSlackBot();
    await bolt.start();
    logger.info('Slack bot connected (Socket Mode)');
  } else {
    logger.warn('Slack tokens not configured — running HTTP-only mode');
  }
}

main().catch((err) => {
  logger.error('Gateway failed to start', err);
  process.exit(1);
});
