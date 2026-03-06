import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
dotenv.config();

import { createApp } from './app';
import { logger } from './logger';
import { initDb } from './db';
import { PORTS } from '@clawfleet/shared';

const PORT = parseInt(process.env.ORCHESTRATOR_PORT || String(PORTS.ORCHESTRATOR), 10);

async function main() {
  initDb();
  const app = createApp();

  app.listen(PORT, () => {
    logger.info(`Orchestrator listening on port ${PORT}`);
  });
}

main().catch((err) => {
  logger.error('Orchestrator failed to start', err);
  process.exit(1);
});
