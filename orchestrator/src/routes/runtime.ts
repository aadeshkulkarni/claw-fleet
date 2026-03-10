import { Router } from 'express';
import { ensureRuntime, stopRuntime, stopAllRuntimes, listRuntimes } from '../services/container';
import { isUserDisabled, isGlobalKillActive } from '../services/killswitch';
import { logger } from '../logger';

export const runtimeRouter = Router();

runtimeRouter.post('/ensure', async (req, res) => {
  try {
    const { slack_user_id } = req.body;
    if (!slack_user_id) {
      return res.status(400).json({ error: 'slack_user_id required' });
    }
    if (isGlobalKillActive()) {
      return res.status(403).json({ error: 'System is disabled by administrator' });
    }
    if (isUserDisabled(slack_user_id)) {
      return res.status(403).json({ error: 'User is disabled by administrator' });
    }
    const info = await ensureRuntime(slack_user_id);
    res.json(info);
  } catch (err: any) {
    logger.error('Failed to ensure runtime', err);
    res.status(500).json({ error: err.message });
  }
});

runtimeRouter.post('/stop', async (req, res) => {
  try {
    const { slack_user_id } = req.body;
    if (!slack_user_id) {
      return res.status(400).json({ error: 'slack_user_id required' });
    }
    await stopRuntime(slack_user_id);
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('Failed to stop runtime', err);
    res.status(500).json({ error: err.message });
  }
});

runtimeRouter.post('/stop-all', async (_req, res) => {
  try {
    await stopAllRuntimes();
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('Failed to stop all runtimes', err);
    res.status(500).json({ error: err.message });
  }
});

runtimeRouter.get('/status', async (_req, res) => {
  try {
    const list = await listRuntimes();
    res.json(list);
  } catch (err: any) {
    logger.error('Failed to list runtimes', err);
    res.status(500).json({ error: err.message });
  }
});
