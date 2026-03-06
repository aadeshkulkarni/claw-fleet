import express from 'express';
import { healthRouter } from './routes/health';
import { runtimeRouter } from './routes/runtime';
import { tokenRouter } from './routes/token';
import { tokenExchangeRouter } from './routes/token-exchange';
import { adminRouter } from './routes/admin';
import { auditRouter } from './routes/audit';
import { oauthRouter } from './routes/oauth';
import { dashboardRouter } from './routes/dashboard';
import { logger } from './logger';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });

  app.use('/health', healthRouter);
  app.use('/runtime', runtimeRouter);
  app.use('/token', tokenRouter);
  app.use('/token', tokenExchangeRouter);
  app.use('/admin', adminRouter);
  app.use('/audit', auditRouter);
  app.use('/oauth', oauthRouter);
  app.use('/dashboard', dashboardRouter);
  app.use('/', oauthRouter); // /connect shortcut

  return app;
}
