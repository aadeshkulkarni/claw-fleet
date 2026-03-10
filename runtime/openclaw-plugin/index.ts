import axios from 'axios';

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://host.docker.internal:3001';
const SLACK_USER_ID = process.env.SLACK_USER_ID || '';

async function acquireToken(scopes: string[]): Promise<string> {
  const leaseRes = await axios.post(`${ORCHESTRATOR_URL}/token/lease`, {
    slack_user_id: SLACK_USER_ID,
    scopes,
  });
  const tokenRes = await axios.post(`${ORCHESTRATOR_URL}/token/exchange`, {
    lease_jwt: leaseRes.data.lease_jwt,
    slack_user_id: SLACK_USER_ID,
  });
  return tokenRes.data.access_token;
}

function isTokenError(err: any): boolean {
  const msg = String(err.response?.data?.error || err.message || '');
  return (
    msg.includes('No Google token') ||
    msg.includes('not connected') ||
    msg.includes('invalid_grant')
  );
}

function notConnectedResult(service: string) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          error: true,
          message: `Google ${service} is not connected. The user needs to connect their Google account first.`,
        }),
      },
    ],
  };
}

export default function register(api: any) {
  // ── get_current_datetime ────────────────────────────────────
  api.registerTool({
    name: 'get_current_datetime',
    description:
      'Returns the current date and time. Call this FIRST before any date-related reasoning — do NOT guess the date from memory. Use the returned value as your reference for "today", "tomorrow", "this week", "next Monday", etc.',
    parameters: {
      type: 'object',
      properties: {
        timezone: {
          type: 'string',
          description: 'IANA timezone (e.g. Asia/Kolkata). Defaults to Asia/Kolkata.',
        },
      },
    },
    async execute(_id: string, params: any) {
      const tz = params?.timezone || 'Asia/Kolkata';
      const now = new Date();
      const formatted = now.toLocaleString('en-US', {
        timeZone: tz,
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              datetime: formatted,
              iso: now.toISOString(),
              timezone: tz,
              unix: now.getTime(),
            }),
          },
        ],
      };
    },
  });

  // ── draft_email ──────────────────────────────────────────────
  api.registerTool({
    name: 'draft_email',
    description:
      'Create a real Gmail draft in the user\'s mailbox. Call this tool with the composed email content when the user asks you to write, draft, compose, or send an email. You (the agent) should write the email body yourself based on the user\'s request, then call this tool. The draft will appear in the user\'s Gmail Drafts folder.',
    parameters: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Recipient email address' },
        subject: { type: 'string', description: 'Email subject line' },
        body: { type: 'string', description: 'Full email body you have composed (plain text)' },
      },
      required: ['to', 'subject', 'body'],
    },
    async execute(_id: string, params: any) {
      const { to, subject, body } = params;

      let accessToken: string;
      try {
        accessToken = await acquireToken([
          'https://www.googleapis.com/auth/gmail.compose',
        ]);
      } catch (err: any) {
        if (isTokenError(err)) return notConnectedResult('Gmail');
        throw err;
      }

      const rfc2822 = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset="UTF-8"',
        '',
        body,
      ].join('\r\n');

      const raw = Buffer.from(rfc2822)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      try {
        const draftRes = await axios.post(
          'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
          { message: { raw } },
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );

        const draftId = draftRes.data.id;
        const messageId = draftRes.data.message?.id || '';
        const draftLink = `https://mail.google.com/mail/u/0/#drafts/${messageId}`;

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                success: true,
                draft_id: draftId,
                message_id: messageId,
                link: draftLink,
                to,
                subject,
              }),
            },
          ],
        };
      } catch (err: any) {
        const status = err.response?.status;
        const detail = err.response?.data?.error?.message || err.message || '';
        if (status === 403) {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: true,
                  message:
                    'Gmail API returned 403 Forbidden. The admin needs to enable the Gmail API in the Google Cloud Console project, and the user may need to disconnect and reconnect their Google account to grant the gmail.compose permission.',
                  detail,
                }),
              },
            ],
          };
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: true,
                message: `Gmail API error (${status || 'unknown'}): ${detail}`,
              }),
            },
          ],
        };
      }
    },
  });

  // ── calendar_freebusy (now uses Events List API) ─────────────
  api.registerTool({
    name: 'calendar_freebusy',
    description:
      "Fetch the user's Google Calendar events for a time range. Returns event titles, start/end times, locations, and attendees. ALWAYS call this tool immediately when the user asks about their schedule, meetings, availability, or calendar — never ask them to clarify dates. Infer reasonable ISO 8601 date ranges from natural language (e.g. 'today' = today 00:00 to 23:59, 'this week' = current Mon–Sun). Default timezone: Asia/Kolkata.",
    parameters: {
      type: 'object',
      properties: {
        start_iso: {
          type: 'string',
          description: 'Start of the time window in ISO 8601 (e.g. 2026-03-06T00:00:00+05:30). Infer from user intent.',
        },
        end_iso: {
          type: 'string',
          description: 'End of the time window in ISO 8601 (e.g. 2026-03-06T23:59:59+05:30). Infer from user intent.',
        },
        timezone: {
          type: 'string',
          description: 'IANA timezone. Default to Asia/Kolkata if not specified by the user.',
        },
      },
      required: ['start_iso', 'end_iso'],
    },
    async execute(_id: string, params: any) {
      const { start_iso, end_iso, timezone } = params;

      let accessToken: string;
      try {
        accessToken = await acquireToken([
          'https://www.googleapis.com/auth/calendar.readonly',
        ]);
      } catch (err: any) {
        if (isTokenError(err)) return notConnectedResult('Calendar');
        throw err;
      }

      const eventsRes = await axios.get(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          params: {
            timeMin: start_iso,
            timeMax: end_iso,
            timeZone: timezone || 'Asia/Kolkata',
            singleEvents: true,
            orderBy: 'startTime',
            maxResults: 25,
          },
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );

      const events = (eventsRes.data.items || []).map((e: any) => ({
        summary: e.summary || '(No title)',
        start: e.start?.dateTime || e.start?.date || '',
        end: e.end?.dateTime || e.end?.date || '',
        location: e.location || null,
        attendees: (e.attendees || []).map((a: any) => a.email),
        link: e.htmlLink || null,
        status: e.status || 'confirmed',
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              event_count: events.length,
              events,
              timeZone: eventsRes.data.timeZone || timezone || 'Asia/Kolkata',
            }),
          },
        ],
      };
    },
  });
}
