import { App } from '@slack/bolt';
import { logger } from './logger';
import { handleDirectMessage } from './handlers/dm';

export async function createSlackBot(): Promise<App> {
  const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_APP_TOKEN,
    socketMode: true,
  });

  app.message(async ({ message, say }) => {
    if (message.channel_type !== 'im' || message.subtype) return;

    const slackUserId = (message as any).user as string;
    const text = (message as any).text as string;

    logger.info(`DM from ${slackUserId}: ${text?.substring(0, 80)}`);

    try {
      const response = await handleDirectMessage(slackUserId, text, null);

      if (response.blocks) {
        await say({ text: response.text, blocks: response.blocks });
      } else {
        await say(response.text);
      }
    } catch (err) {
      logger.error(`Error handling DM from ${slackUserId}`, err);
      await say('Something went wrong processing your request. Please try again.');
    }
  });

  // Handle the button click (Slack requires an ack for interactive components)
  app.action('connect_google', async ({ ack }) => {
    await ack();
  });

  return app;
}
