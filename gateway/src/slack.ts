import { App } from '@slack/bolt';
import { logger } from './logger';
import { handleDirectMessage } from './handlers/dm';
import { classifySpecialIntent } from './services/intent';
import { consumePending } from './services/pending';

let slackClient: any = null;

export function getSlackClient(): any {
  return slackClient;
}

export async function createSlackBot(): Promise<App> {
  const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_APP_TOKEN,
    socketMode: true,
  });

  slackClient = app.client;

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

/**
 * Replay a pending request for a user who just completed OAuth.
 * Called from the gateway's /internal/replay endpoint.
 */
export async function replayPendingRequest(slackUserId: string): Promise<void> {
  const client = getSlackClient();
  if (!client) {
    logger.warn('Cannot replay — Slack client not initialized');
    return;
  }

  const pendingText = consumePending(slackUserId);
  if (!pendingText) {
    logger.debug(`No pending request to replay for ${slackUserId}`);
    return;
  }

  logger.info(`Replaying pending request for ${slackUserId}: ${pendingText.substring(0, 80)}`);

  try {
    const dmRes = await client.conversations.open({ users: slackUserId });
    const channel = dmRes.channel!.id!;

    const thinking = await client.chat.postMessage({
      channel,
      text: '_Google connected! Picking up where we left off..._',
    });

    const response = await handleDirectMessage(slackUserId, pendingText, null);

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
    logger.error(`Failed to replay pending request for ${slackUserId}`, err);
  }
}
