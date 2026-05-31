import type { WebClient } from "@slack/web-api";
import type OpenAI from "openai";
import { createLogger } from "../utils/logger.js";
import { ToolExecutionError } from "../utils/errors.js";

const log = createLogger("slack-tools");

export interface ToolDefinition {
  definition: OpenAI.Chat.Completions.ChatCompletionTool;
  handler: (args: Record<string, unknown>) => Promise<string>;
}

export function createSlackTools(client: WebClient): ToolDefinition[] {
  return [
    {
      definition: {
        type: "function",
        function: {
          name: "get_channel_messages",
          description: "Retrieve recent messages from a Slack channel, optionally filtered by time range.",
          parameters: {
            type: "object",
            properties: {
              channel_name_or_id: { type: "string", description: "Channel name (without #) or channel ID" },
              hours_ago: { type: "number", description: "How many hours back to fetch. Default: 24" },
              limit: { type: "number", description: "Max messages to return. Default: 50" },
            },
            required: ["channel_name_or_id"],
          },
        },
      },
      handler: async (args) => {
        const channelInput = args["channel_name_or_id"] as string;
        const hoursAgo = (args["hours_ago"] as number) || 24;
        const limit = (args["limit"] as number) || 50;

        try {
          const channelId = await resolveChannelId(client, channelInput);
          const oldest = String(Math.floor(Date.now() / 1000) - hoursAgo * 3600);

          const result = await client.conversations.history({
            channel: channelId, oldest, limit, inclusive: true,
          });

          const messages = (result.messages || [])
            .filter((m) => m.type === "message" && !m.subtype)
            .map((m) => ({
              user: m.user, text: m.text, ts: m.ts, thread_ts: m.thread_ts,
              time: m.ts ? new Date(parseFloat(m.ts) * 1000).toISOString() : "unknown",
            }));

          log.info(`Fetched ${messages.length} messages from ${channelInput} (past ${hoursAgo}h)`);
          return JSON.stringify({ channel: channelInput, message_count: messages.length, time_range: `Past ${hoursAgo} hours`, messages });
        } catch (error) {
          throw new ToolExecutionError(`Failed to get messages from ${channelInput}: ${error}`, "get_channel_messages", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "send_message",
          description: "Post a message to a Slack channel or DM.",
          parameters: {
            type: "object",
            properties: {
              channel_name_or_id: { type: "string", description: "Channel name (without #) or channel ID" },
              text: { type: "string", description: "Message text (supports Slack mrkdwn)" },
              thread_ts: { type: "string", description: "Thread timestamp to reply in a thread" },
            },
            required: ["channel_name_or_id", "text"],
          },
        },
      },
      handler: async (args) => {
        const channelInput = args["channel_name_or_id"] as string;
        const text = args["text"] as string;
        const threadTs = args["thread_ts"] as string | undefined;

        try {
          const channelId = await resolveChannelId(client, channelInput);
          const result = await client.chat.postMessage({ channel: channelId, text, thread_ts: threadTs });
          log.info(`Sent message to ${channelInput}`);
          return JSON.stringify({ success: true, channel: channelInput, ts: result.ts });
        } catch (error) {
          throw new ToolExecutionError(`Failed to send message to ${channelInput}: ${error}`, "send_message", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "schedule_message",
          description: "Schedule a message to be posted at a future time. Minimum delay is 1 minute.",
          parameters: {
            type: "object",
            properties: {
              channel_name_or_id: { type: "string", description: "Channel name (without #) or channel ID" },
              text: { type: "string", description: "Message text to schedule" },
              minutes_from_now: { type: "number", description: "Minutes from now to send. Minimum: 1" },
            },
            required: ["channel_name_or_id", "text", "minutes_from_now"],
          },
        },
      },
      handler: async (args) => {
        const channelInput = args["channel_name_or_id"] as string;
        const text = args["text"] as string;
        const minutesFromNow = Math.max(1, (args["minutes_from_now"] as number) || 1);

        try {
          const channelId = await resolveChannelId(client, channelInput);
          const postAt = Math.floor(Date.now() / 1000) + minutesFromNow * 60;
          const scheduledTime = new Date(postAt * 1000).toISOString();

          const result = await client.chat.scheduleMessage({ channel: channelId, text, post_at: postAt });
          log.info(`Scheduled message to ${channelInput} for ${scheduledTime}`);
          return JSON.stringify({ success: true, channel: channelInput, scheduled_message_id: result.scheduled_message_id, post_at: scheduledTime });
        } catch (error) {
          throw new ToolExecutionError(`Failed to schedule message: ${error}`, "schedule_message", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "list_channels",
          description: "List all Slack channels the bot is a member of.",
          parameters: { type: "object", properties: {}, required: [] },
        },
      },
      handler: async () => {
        try {
          const result = await client.conversations.list({ types: "public_channel,private_channel", exclude_archived: true });
          const channels = (result.channels || [])
            .filter((ch) => ch.is_member)
            .map((ch) => ({ id: ch.id, name: ch.name, topic: ch.topic?.value || "", num_members: ch.num_members, is_private: ch.is_private }));
          return JSON.stringify({ channels, count: channels.length });
        } catch (error) {
          throw new ToolExecutionError(`Failed to list channels: ${error}`, "list_channels", { cause: error });
        }
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "get_channel_info",
          description: "Get detailed information about a specific Slack channel.",
          parameters: {
            type: "object",
            properties: {
              channel_name_or_id: { type: "string", description: "Channel name (without #) or channel ID" },
            },
            required: ["channel_name_or_id"],
          },
        },
      },
      handler: async (args) => {
        const channelInput = args["channel_name_or_id"] as string;
        try {
          const channelId = await resolveChannelId(client, channelInput);
          const result = await client.conversations.info({ channel: channelId });
          const ch = result.channel;
          return JSON.stringify({
            id: ch?.id, name: ch?.name, topic: ch?.topic?.value || "", purpose: ch?.purpose?.value || "",
            num_members: ch?.num_members, is_private: ch?.is_private,
            created: ch?.created ? new Date(ch.created * 1000).toISOString() : "unknown",
          });
        } catch (error) {
          throw new ToolExecutionError(`Failed to get channel info for ${channelInput}: ${error}`, "get_channel_info", { cause: error });
        }
      },
    },
  ];
}

async function resolveChannelId(client: WebClient, channelInput: string): Promise<string> {
  if (/^[A-Z0-9]+$/.test(channelInput)) return channelInput;

  const name = channelInput.replace(/^#/, "");
  const result = await client.conversations.list({ types: "public_channel,private_channel", exclude_archived: true, limit: 1000 });
  const match = (result.channels || []).find((ch) => ch.name === name);
  if (!match?.id) throw new Error(`Channel not found: "${name}"`);
  return match.id;
}
