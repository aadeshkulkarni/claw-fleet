import { App } from '@slack/bolt';
import { logger } from './logger';
import { handleDirectMessage } from './handlers/dm';
import { classifySpecialIntent } from './services/intent';

export async function createSlackBot(): Promise<App> {
  const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_APP_TOKEN,
    socketMode: true,
  });

  app.message(async ({ message, say, client }) => {
    if (message.channel_type !== 'im' || message.subtype) return;

    const slackUserId = (message as any).user as string;
    const text = (message as any).text as string;
    const channel = message.channel;

    logger.info(`DM from ${slackUserId}: ${text?.substring(0, 80)}`);

    const special = classifySpecialIntent(text);

    if (special) {
      try {
        const response = await handleDirectMessage(slackUserId, text, null);
        if (response.blocks) {
          await say({ text: response.text, blocks: response.blocks });
        } else {
          await say(response.text);
        }
      } catch (err) {
        logger.error(`Error handling special intent from ${slackUserId}`, err);
        await say('Something went wrong. Please try again.');
      }
      return;
    }

    const thinking = await say('_Working on it — hang tight..._');

    try {
      const response = await handleDirectMessage(slackUserId, text, null);

      if (response.blocks) {
        await client.chat.update({
          channel,
          ts: thinking.ts!,
          text: response.text,
          blocks: response.blocks,
        });
      } else {
        await client.chat.update({
          channel,
          ts: thinking.ts!,
          text: response.text,
        });
      }
    } catch (err) {
      logger.error(`Error handling DM from ${slackUserId}`, err);
      await client.chat.update({
        channel,
        ts: thinking.ts!,
        text: 'Something went wrong processing your request. Please try again.',
      });
    }
  });

  app.action('connect_google', async ({ ack }) => {
    await ack();
  });

  return app;
}
