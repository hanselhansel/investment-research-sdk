/**
 * Claude Agent SDK Client
 * Wrapper for @anthropic-ai/claude-agent-sdk
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ModelType } from '../types/agent.js';
import type { AgentTool } from '../agents/base-agent.js';

/**
 * Message role type
 */
type MessageRole = 'user' | 'assistant';

/**
 * Message content types
 */
interface TextContent {
  type: 'text';
  text: string;
}

interface ToolUseContent {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

interface ToolResultContent {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
}

type ContentBlock = TextContent | ToolUseContent | ToolResultContent;

/**
 * Conversation message
 */
interface Message {
  role: MessageRole;
  content: string | ContentBlock[];
}

/**
 * Tool definition for Anthropic API
 */
interface AnthropicTool {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

/**
 * Agent run result
 */
export interface AgentRunResult {
  content: string;
  turns: number;
  toolCalls: number;
  stopReason: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Claude client configuration
 */
export interface ClaudeClientConfig {
  apiKey?: string;
  defaultModel?: ModelType;
  maxTokens?: number;
  maxTurns?: number;
  verbose?: boolean;
}

/**
 * Claude Agent Client
 * Manages agentic conversations with tool use
 */
export class ClaudeClient {
  private client: Anthropic;
  private defaultModel: ModelType;
  private maxTokens: number;
  private maxTurns: number;
  private verbose: boolean;

  constructor(config: ClaudeClientConfig = {}) {
    this.client = new Anthropic({
      apiKey: config.apiKey || process.env.ANTHROPIC_API_KEY,
    });
    this.defaultModel = config.defaultModel || 'claude-sonnet-4-5-20250929';
    this.maxTokens = config.maxTokens || 8192;
    this.maxTurns = config.maxTurns || 20;
    this.verbose = config.verbose || false;
  }

  /**
   * Convert AgentTool to Anthropic tool format
   */
  private convertTool(tool: AgentTool): AnthropicTool {
    return {
      name: tool.name,
      description: tool.description,
      input_schema: {
        type: 'object',
        properties: tool.inputSchema.properties as Record<string, unknown>,
        required: tool.inputSchema.required as string[],
      },
    };
  }

  /**
   * Run an agentic conversation with tools
   */
  async runAgent(
    systemPrompt: string,
    userMessage: string,
    tools: AgentTool[],
    options: {
      model?: ModelType;
      maxTurns?: number;
      maxTokens?: number;
      onToolCall?: (name: string, input: unknown) => void;
      onResponse?: (text: string) => void;
    } = {}
  ): Promise<AgentRunResult> {
    const model = options.model || this.defaultModel;
    const maxTurns = options.maxTurns || this.maxTurns;
    const maxTokens = options.maxTokens || this.maxTokens;

    // Convert tools to Anthropic format
    const anthropicTools = tools.map(t => this.convertTool(t));

    // Build tool lookup map
    const toolMap = new Map<string, AgentTool>();
    for (const tool of tools) {
      toolMap.set(tool.name, tool);
    }

    // Initialize conversation
    const messages: Message[] = [
      { role: 'user', content: userMessage },
    ];

    let turns = 0;
    let toolCalls = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let finalContent = '';
    let stopReason = '';

    // Agentic loop
    while (turns < maxTurns) {
      turns++;

      if (this.verbose) {
        console.log(`[Turn ${turns}] Calling ${model}...`);
      }

      // Call Claude
      const response = await this.client.messages.create({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        tools: anthropicTools.length > 0 ? anthropicTools : undefined,
        messages: messages as Anthropic.MessageParam[],
      });

      // Track tokens
      totalInputTokens += response.usage.input_tokens;
      totalOutputTokens += response.usage.output_tokens;
      stopReason = response.stop_reason || '';

      // Process response content
      const assistantContent: ContentBlock[] = [];
      const toolResults: ToolResultContent[] = [];
      let hasToolUse = false;

      for (const block of response.content) {
        if (block.type === 'text') {
          assistantContent.push({ type: 'text', text: block.text });
          finalContent = block.text;

          if (options.onResponse) {
            options.onResponse(block.text);
          }
        } else if (block.type === 'tool_use') {
          hasToolUse = true;
          toolCalls++;

          assistantContent.push({
            type: 'tool_use',
            id: block.id,
            name: block.name,
            input: block.input as Record<string, unknown>,
          });

          if (this.verbose) {
            console.log(`[Tool Call] ${block.name}`);
          }

          if (options.onToolCall) {
            options.onToolCall(block.name, block.input);
          }

          // Run the tool
          const tool = toolMap.get(block.name);
          let toolResult: string;

          if (tool) {
            try {
              const result = await tool.run(block.input);
              toolResult = typeof result === 'string' ? result : JSON.stringify(result);
            } catch (error) {
              toolResult = `Error: ${error instanceof Error ? error.message : 'Unknown error'}`;
            }
          } else {
            toolResult = `Error: Unknown tool ${block.name}`;
          }

          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: toolResult,
          });
        }
      }

      // Add assistant message
      messages.push({ role: 'assistant', content: assistantContent });

      // If there were tool calls, add results and continue
      if (hasToolUse && toolResults.length > 0) {
        messages.push({ role: 'user', content: toolResults });
      } else {
        // No tool calls, we're done
        break;
      }

      // Check stop reason
      if (response.stop_reason === 'end_turn') {
        break;
      }
    }

    return {
      content: finalContent,
      turns,
      toolCalls,
      stopReason,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    };
  }

  /**
   * Simple message (no tools)
   */
  async message(
    systemPrompt: string,
    userMessage: string,
    options: { model?: ModelType; maxTokens?: number } = {}
  ): Promise<string> {
    const response = await this.client.messages.create({
      model: options.model || this.defaultModel,
      max_tokens: options.maxTokens || this.maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });

    const textBlock = response.content.find(b => b.type === 'text');
    return textBlock?.type === 'text' ? textBlock.text : '';
  }
}

/**
 * Singleton client instance
 */
let defaultClient: ClaudeClient | null = null;

export function getClaudeClient(config?: ClaudeClientConfig): ClaudeClient {
  if (!defaultClient) {
    defaultClient = new ClaudeClient(config);
  }
  return defaultClient;
}

export function resetClaudeClient(): void {
  defaultClient = null;
}
