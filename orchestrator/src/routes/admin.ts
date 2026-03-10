import { Router } from 'express';
import { getKillSwitchState, setGlobalKill, disableUser, enableUser, isUserDisabled } from '../services/killswitch';
import { stopAllRuntimes, stopRuntime, listRuntimes } from '../services/container';
import { getDb } from '../db';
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

const slackProfileCache = new Map<string, { display_name: string; real_name: string; avatar: string }>();

async function resolveSlackProfile(userId: string) {
  if (slackProfileCache.has(userId)) return slackProfileCache.get(userId)!;

  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) return { display_name: '', real_name: '', avatar: '' };

  try {
    const resp = await fetch(`https://slack.com/api/users.info?user=${userId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await resp.json()) as any;
    if (data.ok && data.user) {
      const profile = {
        display_name: data.user.profile?.display_name || data.user.profile?.real_name || '',
        real_name: data.user.real_name || data.user.profile?.real_name || '',
        avatar: data.user.profile?.image_48 || '',
      };
      slackProfileCache.set(userId, profile);
      return profile;
    }
  } catch (err) {
    logger.warn(`Failed to resolve Slack profile for ${userId}`, err);
  }

  const fallback = { display_name: '', real_name: '', avatar: '' };
  slackProfileCache.set(userId, fallback);
  return fallback;
}

adminRouter.get('/users', async (_req, res) => {
  try {
    const db = getDb();
    const fromAudit = db
      .prepare('SELECT DISTINCT slack_user_id FROM audit_events')
      .all() as { slack_user_id: string }[];
    const fromTokens = db
      .prepare('SELECT slack_user_id, created_at FROM google_tokens')
      .all() as { slack_user_id: string; created_at: string }[];

    const tokenMap = new Map(fromTokens.map((t) => [t.slack_user_id, t.created_at]));
    const allIds = new Set([
      ...fromAudit.map((r) => r.slack_user_id),
      ...fromTokens.map((r) => r.slack_user_id),
    ]);

    const runtimes = await listRuntimes();
    const runtimeMap = new Map(runtimes.map((r) => [r.slack_user_id, r.status]));

    const profiles = await Promise.all(
      Array.from(allIds).map(async (id) => {
        const profile = await resolveSlackProfile(id);
        return { id, profile };
      }),
    );

    const users = profiles.map(({ id, profile }) => ({
      slack_user_id: id,
      display_name: profile.display_name,
      real_name: profile.real_name,
      avatar: profile.avatar,
      disabled: isUserDisabled(id),
      google_connected: tokenMap.has(id),
      google_connected_at: tokenMap.get(id) || null,
      runtime_status: runtimeMap.get(id) || 'stopped',
    }));

    res.json(users);
  } catch (err: any) {
    logger.error('Failed to list users', err);
    res.status(500).json({ error: err.message });
  }
});
