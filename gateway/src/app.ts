import express from 'express';
import { healthRouter } from './routes/health';
import { logger } from './logger';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });

  app.use('/health', healthRouter);

  return app;
}
