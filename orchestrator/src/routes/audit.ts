import { Router } from 'express';
import { getAuditEvents, insertAuditEvent } from '../db';
import { logger } from '../logger';
import type { AuditEvent } from '@clawfleet/shared';

export const auditRouter = Router();

auditRouter.get('/events', (req, res) => {
  const slackUserId = req.query.slack_user_id as string | undefined;
  const limit = parseInt(req.query.limit as string) || 50;
  const events = getAuditEvents(slackUserId, limit);
  res.json(events);
});

auditRouter.post('/record', (req, res) => {
  try {
    const event = req.body as AuditEvent;
    insertAuditEvent(event);
    logger.debug(`Audit recorded: ${event.tool_name} ${event.decision} for ${event.slack_user_id}`);
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('Failed to record audit event', err);
    res.status(500).json({ error: err.message });
  }
});
