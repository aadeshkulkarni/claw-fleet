import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import { getStoredToken } from '../db';
import { logger } from '../logger';

export const tokenExchangeRouter = Router();

const JWT_SECRET = process.env.HMAC_SECRET || 'dev-secret';

tokenExchangeRouter.post('/exchange', async (req, res) => {
  const { lease_jwt, slack_user_id } = req.body;

  if (!lease_jwt || !slack_user_id) {
    return res.status(400).json({ error: 'lease_jwt and slack_user_id required' });
  }

  try {
    const decoded = jwt.verify(lease_jwt, JWT_SECRET) as { sub: string; scopes: string[] };
    if (decoded.sub !== slack_user_id) {
      return res.status(403).json({ error: 'Lease user mismatch' });
    }

    const stored = getStoredToken(slack_user_id);
    if (!stored) {
      return res.status(404).json({ error: 'No Google token found' });
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET
    );

    oauth2Client.setCredentials({
      refresh_token: stored.refresh_token,
      access_token: stored.access_token,
    });

    const { credentials } = await oauth2Client.refreshAccessToken();

    res.json({
      access_token: credentials.access_token,
      expires_at: credentials.expiry_date
        ? new Date(credentials.expiry_date).toISOString()
        : null,
    });
  } catch (err: any) {
    logger.error('Token exchange failed', err);
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired lease' });
    }
    res.status(500).json({ error: err.message });
  }
});
