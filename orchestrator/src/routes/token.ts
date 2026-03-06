import { Router } from 'express';
import { createTokenLease } from '../services/token';
import { logger } from '../logger';

export const tokenRouter = Router();

tokenRouter.post('/lease', async (req, res) => {
  try {
    const { slack_user_id, scopes } = req.body;
    if (!slack_user_id || !scopes) {
      return res.status(400).json({ error: 'slack_user_id and scopes required' });
    }
    const lease = await createTokenLease(slack_user_id, scopes);
    res.json(lease);
  } catch (err: any) {
    logger.error('Failed to create token lease', err);
    res.status(500).json({ error: err.message });
  }
});
