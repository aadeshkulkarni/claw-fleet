import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
dotenv.config();

import { createApp } from './app';
import { logger } from './logger';
import { PORTS } from '@clawfleet/shared';

const PORT = parseInt(process.env.PORT || String(PORTS.RUNTIME), 10);

async function main() {
  const app = createApp();

  app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Runtime listening on port ${PORT} (user: ${process.env.SLACK_USER_ID || 'unknown'})`);
  });
}

main().catch((err) => {
  logger.error('Runtime failed to start', err);
  process.exit(1);
});
