import type { App } from "@slack/bolt";
import type { Agent } from "../agent/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("handler");

export function registerMessageHandlers(app: App, agent: Agent): void {
  // Direct Messages
  app.message(async ({ message, say }) => {
    if (message.subtype !== undefined) return;
    if (!("text" in message) || !message.text || !("user" in message) || !message.user) return;

    const userId = message.user;
    const text = message.text;
    const channelId = message.channel;

    log.info(`DM from ${userId}: "${text.substring(0, 80)}"`);

    try {
      const response = await agent.handleMessage(userId, text, channelId);
      await say({
        text: response,
        thread_ts: "thread_ts" in message ? (message.thread_ts as string) : undefined,
      });
    } catch (error) {
      log.error(`Failed to handle DM from ${userId}:`, { error });
      await say({ text: "Sorry, I encountered an error processing your message. Please try again." });
    }
  });

  // @mentions in channels
  app.event("app_mention", async ({ event, say }) => {
    const userId = event.user ?? "unknown";
    const channelId: string = event.channel ?? "";
    const threadTs = event.thread_ts || event.ts;

    const text = event.text.replace(/<@[A-Z0-9]+>/g, "").trim();

    if (!text) {
      await say({ text: "How can I help? Try asking me to summarize a channel, create a GitHub issue, or schedule a message.", thread_ts: threadTs });
      return;
    }

    log.info(`Mentioned in ${channelId} by ${userId}: "${text.substring(0, 80)}"`);

    try {
      const response = await agent.handleMessage(userId, text, channelId);
      await say({ text: response, thread_ts: threadTs });
    } catch (error) {
      log.error(`Failed to handle mention in ${channelId}:`, { error });
      await say({ text: "Sorry, I ran into an issue. Please try again.", thread_ts: threadTs });
    }
  });

  log.info("Message handlers registered");
}
