import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { TOKEN_LEASE_TTL_SECONDS, type TokenLease } from '@clawfleet/shared';
import { getStoredToken } from '../db';
import { logger } from '../logger';

const JWT_SECRET = process.env.HMAC_SECRET || 'dev-secret';

export async function createTokenLease(
  slackUserId: string,
  scopes: string[]
): Promise<TokenLease> {
  const stored = getStoredToken(slackUserId);
  if (!stored) {
    throw new Error(`No Google token found for user ${slackUserId}. Please connect via /connect.`);
  }

  const expiresAt = new Date(Date.now() + TOKEN_LEASE_TTL_SECONDS * 1000).toISOString();

  const leaseJwt = jwt.sign(
    {
      sub: slackUserId,
      scopes,
      token_ref: crypto.createHash('sha256').update(stored.refresh_token).digest('hex').slice(0, 16),
    },
    JWT_SECRET,
    { expiresIn: TOKEN_LEASE_TTL_SECONDS }
  );

  logger.info(`Issued token lease for ${slackUserId}, scopes: ${scopes.join(',')}`);

  return { lease_jwt: leaseJwt, expires_at: expiresAt };
}
