import express from 'express';
import { healthRouter } from './routes/health';
import { replayPendingRequest } from './slack';
import { logger } from './logger';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });

  app.use('/health', healthRouter);

  app.post('/internal/replay', async (req, res) => {
    const { slack_user_id } = req.body;
    if (!slack_user_id) {
      return res.status(400).json({ error: 'slack_user_id required' });
    }

    replayPendingRequest(slack_user_id).catch((err) => {
      logger.error(`Replay failed for ${slack_user_id}`, err);
    });

    res.json({ ok: true, message: 'replay triggered' });
  });

  return app;
}
