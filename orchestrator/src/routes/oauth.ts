import { Router } from 'express';
import { google } from 'googleapis';
import { storeGoogleToken, removeGoogleToken } from '../db';
import { logger } from '../logger';

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://gateway:3000';

export const oauthRouter = Router();

function getOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/oauth/callback'
  );
}

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/gmail.compose',
];

const pendingStates = new Map<string, string>();

oauthRouter.get('/connect', (req, res) => {
  const slackUserId = req.query.user as string;
  if (!slackUserId) {
    return res.status(400).send('Missing ?user=SLACK_USER_ID');
  }

  const state = `${slackUserId}:${Date.now()}`;
  pendingStates.set(state, slackUserId);

  setTimeout(() => pendingStates.delete(state), 10 * 60 * 1000);

  const client = getOAuth2Client();
  const url = client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    state,
    prompt: 'consent',
  });

  res.redirect(url);
});

oauthRouter.get('/callback', async (req, res) => {
  const { code, state } = req.query;

  if (!code || !state) {
    return res.status(400).send('Missing code or state');
  }

  const slackUserId = pendingStates.get(state as string);
  if (!slackUserId) {
    return res.status(400).send('Invalid or expired state. Please try /connect again.');
  }

  pendingStates.delete(state as string);

  try {
    const client = getOAuth2Client();
    const { tokens } = await client.getToken(code as string);

    if (!tokens.refresh_token) {
      return res.status(400).send('No refresh token received. Try revoking access and reconnecting.');
    }

    storeGoogleToken(
      slackUserId,
      tokens.access_token || '',
      tokens.refresh_token,
      SCOPES.join(' ')
    );

    logger.info(`Google OAuth connected for ${slackUserId}`);

    fetch(`${GATEWAY_URL}/internal/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slack_user_id: slackUserId }),
      signal: AbortSignal.timeout(5_000),
    })
      .then(() => logger.info(`Triggered pending-request replay for ${slackUserId}`))
      .catch((err: any) => logger.debug(`Replay trigger skipped: ${err.message}`));

    res.send(`
      <html><body style="font-family:sans-serif;text-align:center;padding:60px">
        <h2>Connected!</h2>
        <p>Your Google account is now linked to your Slack user <code>${slackUserId}</code>.</p>
        <p>You can close this window and return to Slack.</p>
      </body></html>
    `);
  } catch (err: any) {
    logger.error('OAuth callback failed', err);
    res.status(500).send('OAuth error: ' + err.message);
  }
});

oauthRouter.post('/disconnect', (req, res) => {
  const { slack_user_id } = req.body;
  if (!slack_user_id) {
    return res.status(400).json({ error: 'slack_user_id required' });
  }
  removeGoogleToken(slack_user_id);
  logger.info(`Google OAuth disconnected for ${slack_user_id}`);
  res.json({ ok: true });
});
