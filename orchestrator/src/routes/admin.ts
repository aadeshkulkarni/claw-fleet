import { Router } from 'express';
import { getKillSwitchState, setGlobalKill, disableUser, enableUser } from '../services/killswitch';
import { stopAllRuntimes, stopRuntime } from '../services/container';
import { logger } from '../logger';

export const adminRouter = Router();

const requireAdmin = (req: any, res: any, next: any) => {
  const key = req.headers['x-admin-key'];
  if (!key || key !== process.env.ADMIN_API_KEY) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
};

// Unauthenticated — for internal gateway polling only (same Docker network)
adminRouter.get('/kill-switch-state', (_req, res) => {
  res.json(getKillSwitchState());
});

adminRouter.use(requireAdmin);

adminRouter.get('/kill-switch', (_req, res) => {
  res.json(getKillSwitchState());
});

adminRouter.post('/kill-switch/global', async (req, res) => {
  const { enabled } = req.body;
  setGlobalKill(!!enabled);
  if (enabled) {
    logger.warn('GLOBAL KILL SWITCH ACTIVATED');
    await stopAllRuntimes();
  } else {
    logger.info('Global kill switch deactivated');
  }
  res.json({ ok: true, global_kill: !!enabled });
});

adminRouter.post('/kill-switch/user/disable', async (req, res) => {
  const { slack_user_id } = req.body;
  if (!slack_user_id) return res.status(400).json({ error: 'slack_user_id required' });
  disableUser(slack_user_id);
  await stopRuntime(slack_user_id).catch(() => {});
  logger.warn(`User ${slack_user_id} disabled`);
  res.json({ ok: true });
});

adminRouter.post('/kill-switch/user/enable', (req, res) => {
  const { slack_user_id } = req.body;
  if (!slack_user_id) return res.status(400).json({ error: 'slack_user_id required' });
  enableUser(slack_user_id);
  logger.info(`User ${slack_user_id} enabled`);
  res.json({ ok: true });
});
