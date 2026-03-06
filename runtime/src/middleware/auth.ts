import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { ToolRequest } from '@clawfleet/shared';
import { logger } from '../logger';

const HMAC_SECRET = process.env.HMAC_SECRET || 'dev-secret';

export function verifySignature(req: Request, res: Response, next: NextFunction) {
  const body = req.body as ToolRequest;

  if (!body.signature) {
    logger.warn('Request rejected: missing signature');
    return res.status(401).json({ error: 'Missing signature' });
  }

  if (body.expires_at && new Date(body.expires_at) < new Date()) {
    logger.warn(`Request rejected: expired (${body.expires_at})`);
    return res.status(401).json({ error: 'Request expired' });
  }

  const { signature, ...payload } = body;
  const expected = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(JSON.stringify(payload))
    .digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    logger.warn('Request rejected: invalid signature');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  next();
}
