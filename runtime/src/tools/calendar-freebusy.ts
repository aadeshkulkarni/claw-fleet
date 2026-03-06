import { google } from 'googleapis';
import axios from 'axios';
import type { CalendarFreeBusyInput, CalendarFreeBusyOutput } from '@clawfleet/shared';
import { logger } from '../logger';

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://host.docker.internal:3001';

export async function calendarFreeBusy(input: CalendarFreeBusyInput): Promise<CalendarFreeBusyOutput> {
  const slackUserId = process.env.SLACK_USER_ID;
  if (!slackUserId) throw new Error('SLACK_USER_ID not set in runtime environment');

  logger.info(`Checking free/busy for ${slackUserId}: ${input.start_iso} to ${input.end_iso}`);

  try {
    const leaseRes = await axios.post(`${ORCHESTRATOR_URL}/token/lease`, {
      slack_user_id: slackUserId,
      scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    });

    const { lease_jwt } = leaseRes.data;

    const tokenRes = await axios.post(`${ORCHESTRATOR_URL}/token/exchange`, {
      lease_jwt,
      slack_user_id: slackUserId,
    });

    const { access_token } = tokenRes.data;

    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const freeBusyRes = await calendar.freebusy.query({
      requestBody: {
        timeMin: input.start_iso,
        timeMax: input.end_iso,
        timeZone: input.timezone,
        items: [{ id: 'primary' }],
      },
    });

    const busyBlocks =
      freeBusyRes.data.calendars?.primary?.busy?.map((b) => ({
        start: b.start || '',
        end: b.end || '',
      })) || [];

    return {
      status: busyBlocks.length > 0 ? 'busy' : 'free',
      busy_blocks: busyBlocks,
      suggested_slots: [],
    };
  } catch (err: any) {
    const errMsg = err.response?.data?.error || err.message || '';
    const isTokenError =
      err.response?.status === 400 ||
      err.response?.status === 404 ||
      err.response?.status === 500 ||
      errMsg.includes('No Google token') ||
      errMsg.includes('token') ||
      errMsg.includes('connect');
    if (isTokenError) {
      logger.warn(`Google not connected for ${slackUserId}, returning mock data`);
      return mockFreeBusy(input);
    }
    logger.error('Calendar API error', err);
    throw err;
  }
}

function mockFreeBusy(input: CalendarFreeBusyInput): CalendarFreeBusyOutput & { _mock: boolean } {
  return {
    status: 'free',
    busy_blocks: [],
    suggested_slots: [
      { start: input.start_iso, end: input.end_iso },
    ],
    _mock: true,
  };
}
