import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'runtime',
    user: process.env.SLACK_USER_ID || 'unknown',
    timestamp: new Date().toISOString(),
  });
});
