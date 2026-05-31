import type OpenAI from "openai";
import type { MemoryContext } from "../memory/index.js";
import { buildSystemPrompt } from "./prompts.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("planner");

export interface AgentPlan {
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
  usedRAG: boolean;
}

export class AgentPlanner {
  /** Assemble the full messages array for the LLM call. */
  buildPlan(
    userMessage: string,
    memoryContext: MemoryContext,
    ragContext: string,
    toolNames: string[]
  ): AgentPlan {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];

    const systemPrompt = buildSystemPrompt(memoryContext, ragContext, toolNames);
    messages.push({ role: "system", content: systemPrompt });

    for (const msg of memoryContext.conversationHistory) {
      messages.push({ role: msg.role, content: msg.content });
    }

    messages.push({ role: "user", content: userMessage });

    log.debug(`Plan built: ${messages.length} messages, ${systemPrompt.length} chars system prompt`);

    return { messages, usedRAG: ragContext.length > 0 };
  }
}
