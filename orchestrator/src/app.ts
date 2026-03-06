import express from 'express';
import { healthRouter } from './routes/health';
import { runtimeRouter } from './routes/runtime';
import { tokenRouter } from './routes/token';
import { tokenExchangeRouter } from './routes/token-exchange';
import { adminRouter } from './routes/admin';
import { auditRouter } from './routes/audit';
import { oauthRouter } from './routes/oauth';
import { logger } from './logger';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (_req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use('/health', healthRouter);
  app.use('/runtime', runtimeRouter);
  app.use('/token', tokenRouter);
  app.use('/token', tokenExchangeRouter);
  app.use('/admin', adminRouter);
  app.use('/audit', auditRouter);
  app.use('/oauth', oauthRouter);
  app.use('/', oauthRouter); // /connect shortcut

  return app;
}
