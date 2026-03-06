const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_EXTERNAL_URL || process.env.ORCHESTRATOR_URL || 'http://localhost:3001';

export function getConnectUrl(slackUserId: string): string {
  const base = ORCHESTRATOR_URL.replace('orchestrator', 'localhost');
  return `${base}/connect?user=${slackUserId}`;
}

export function connectBlocks(slackUserId: string) {
  const url = getConnectUrl(slackUserId);
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: ':link: *Connect your Google account* to enable calendar features and personalized results.',
      },
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Connect Google Account', emoji: true },
          url,
          action_id: 'connect_google',
          style: 'primary',
        },
      ],
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: 'This grants read-only calendar access. You can disconnect anytime.',
        },
      ],
    },
  ];
}

export function connectNudgeBlocks(slackUserId: string) {
  const url = getConnectUrl(slackUserId);
  return [
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `:information_source: _This is mock data. <${url}|Connect your Google account> for real calendar results._`,
        },
      ],
    },
  ];
}
