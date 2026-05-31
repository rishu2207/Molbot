import { App, LogLevel } from "@slack/bolt";
import { config } from "./utils/config.js";

export const app = new App({
  token: config.slack.botToken,
  appToken: config.slack.appToken,
  socketMode: true,
  logLevel: config.app.logLevel === "debug" ? LogLevel.DEBUG : LogLevel.INFO,
});

export const slackClient = app.client;
