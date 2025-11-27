/**
 * BaseAgent Abstract Class
 * Foundation for all agents in the Investment Research SDK
 */

import type {
  AgentConfig,
  AgentContext,
  AgentOutput,
  AgentQuality,
  ModelType,
  PhaseNumber,
  ClaimRegistryEntry,
} from '../types/agent.js';
import type { Citation, Finding } from '../types/finding.js';
import type { LoadedPrompt } from '../utils/prompt-loader.js';
import { getDefaultPromptLoader, type PromptLoader } from '../utils/prompt-loader.js';
import { getClaudeClient, type AgentRunResult } from '../sdk/claude-client.js';

/**
 * Agent execution options
 */
export interface AgentExecutionOptions {
  /** Maximum turns for agent conversation */
  maxTurns?: number;
  /** Timeout in milliseconds */
  timeoutMs?: number;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Custom model override */
  model?: ModelType;
}

/**
 * Agent execution result
 */
export interface AgentExecutionResult<T = unknown> {
  success: boolean;
  output?: AgentOutput<T>;
  error?: string;
  durationMs: number;
  turns: number;
}

/**
 * Tool definition for agent
 */
export interface AgentTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: unknown) => Promise<unknown>;
}

/**
 * Abstract base class for all agents
 */
export abstract class BaseAgent<TPayload = unknown> {
  protected readonly config: AgentConfig;
  protected readonly promptLoader: PromptLoader;
  protected loadedPrompt: LoadedPrompt | null = null;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    this.config = config;
    this.promptLoader = promptLoader ?? getDefaultPromptLoader();
  }

  /**
   * Get agent ID
   */
  get id(): string {
    return this.config.id;
  }

  /**
   * Get agent name
   */
  get name(): string {
    return this.config.name;
  }

  /**
   * Get agent category
   */
  get category(): string {
    return this.config.category;
  }

  /**
   * Load the agent's prompt from file
   */
  async loadPrompt(): Promise<LoadedPrompt> {
    if (!this.loadedPrompt) {
      const prompt = await this.promptLoader.loadPrompt(this.config.id, this.config.category);
      if (!prompt) {
        throw new Error(`Prompt not found for agent ${this.config.id} in category ${this.config.category}`);
      }
      this.loadedPrompt = prompt;
    }
    return this.loadedPrompt;
  }

  /**
   * Build the system prompt for the agent
   * Combines the loaded prompt with context-specific information
   */
  protected async buildSystemPrompt(context: AgentContext): Promise<string> {
    const prompt = await this.loadPrompt();

    // Inject context variables into the prompt
    let systemPrompt = prompt.content;

    // Replace template variables
    systemPrompt = systemPrompt
      .replace(/\{\{SYMBOL\}\}/g, context.symbol)
      .replace(/\{\{COMPANY_NAME\}\}/g, context.companyName || context.symbol)
      .replace(/\{\{SECTOR\}\}/g, context.sector || 'Unknown')
      .replace(/\{\{SESSION_ID\}\}/g, context.sessionId)
      .replace(/\{\{PHASE\}\}/g, context.currentPhase)
      .replace(/\{\{PIPELINE\}\}/g, context.pipeline);

    // Add context-specific sections
    systemPrompt = this.appendContextSections(systemPrompt, context);

    return systemPrompt;
  }

  /**
   * Append context-specific sections to the prompt
   */
  protected appendContextSections(prompt: string, context: AgentContext): string {
    const sections: string[] = [prompt];

    // Add portfolio context if available
    if (context.portfolioContext.holdings.length > 0) {
      sections.push(this.formatPortfolioContext(context));
    }

    // Add prior research summary if available
    if (context.priorResearch.length > 0) {
      sections.push(this.formatPriorResearch(context));
    }

    // Add SoT snapshot if available
    if (Object.keys(context.sotSnapshot).length > 0) {
      sections.push(this.formatSoTSnapshot(context));
    }

    // Add phase inputs if available
    if (Object.keys(context.phaseInputs).length > 0) {
      sections.push(this.formatPhaseInputs(context));
    }

    return sections.join('\n\n---\n\n');
  }

  /**
   * Format portfolio context section
   */
  protected formatPortfolioContext(context: AgentContext): string {
    const holdings = context.portfolioContext.holdings;
    const currentHolding = holdings.find(h => h.symbol === context.symbol);

    let section = '## Portfolio Context\n\n';

    if (currentHolding) {
      section += `**Current Position in ${context.symbol}:**\n`;
      section += `- Shares: ${currentHolding.shares}\n`;
      section += `- Average Cost: $${currentHolding.avgCost.toFixed(2)}\n`;
      section += `- Current Price: $${currentHolding.currentPrice.toFixed(2)}\n`;
      section += `- Market Value: $${currentHolding.marketValue.toFixed(2)}\n`;
      section += `- Portfolio Weight: ${(currentHolding.weight * 100).toFixed(2)}%\n`;
    } else {
      section += `**${context.symbol} is NOT currently held in portfolio.**\n`;
    }

    section += `\n**Portfolio Summary:**\n`;
    section += `- Total Value: $${context.portfolioContext.totalValue.toLocaleString()}\n`;
    section += `- Cash Balance: $${context.portfolioContext.cashBalance.toLocaleString()}\n`;

    return section;
  }

  /**
   * Format prior research section
   */
  protected formatPriorResearch(context: AgentContext): string {
    const research = context.priorResearch.slice(0, 3); // Last 3 research sessions

    let section = '## Prior Research\n\n';

    for (const r of research) {
      section += `### ${r.date} (Quality: ${r.qualityScore}/100)\n`;
      section += `${r.summary}\n\n`;
      section += `**Key Findings:**\n`;
      for (const finding of r.keyFindings.slice(0, 5)) {
        section += `- ${finding}\n`;
      }
      section += `**Recommendation:** ${r.recommendation}\n\n`;
    }

    return section;
  }

  /**
   * Format SoT snapshot section
   */
  protected formatSoTSnapshot(context: AgentContext): string {
    let section = '## Source of Truth Snapshot\n\n';
    section += '| Metric | Value | Status | Phase |\n';
    section += '|--------|-------|--------|-------|\n';

    for (const [path, metric] of Object.entries(context.sotSnapshot)) {
      section += `| ${path} | ${metric.displayValue} | ${metric.verificationStatus} | ${metric.writtenByPhase} |\n`;
    }

    return section;
  }

  /**
   * Format phase inputs section
   */
  protected formatPhaseInputs(context: AgentContext): string {
    let section = '## Phase Inputs\n\n';
    section += '```json\n';
    section += JSON.stringify(context.phaseInputs, null, 2);
    section += '\n```\n';
    return section;
  }

  /**
   * Get tools available to this agent
   * Override in subclasses to provide specific tools
   */
  protected abstract getTools(): AgentTool[];

  /**
   * Parse the agent's output into the expected payload type
   * Override in subclasses to handle specific output formats
   */
  protected abstract parseOutput(rawOutput: string, context: AgentContext): TPayload;

  /**
   * Extract findings from the agent's output
   * Override in subclasses for specific extraction logic
   */
  protected abstract extractFindings(payload: TPayload, context: AgentContext): Finding[];

  /**
   * Extract claims for SoT verification
   * Override in subclasses for specific claim extraction
   */
  protected abstract extractClaims(payload: TPayload, context: AgentContext): ClaimRegistryEntry[];

  /**
   * Extract citations from the agent's output
   * Override in subclasses for specific citation extraction
   */
  protected abstract extractCitations(payload: TPayload, context: AgentContext): Citation[];

  /**
   * Calculate quality metrics for the output
   */
  protected calculateQuality(
    payload: TPayload,
    findings: Finding[],
    citations: Citation[]
  ): AgentQuality {
    // Count citations by tier
    const primaryCount = citations.filter(c => c.source.tier === 'PRIMARY').length;
    const secondaryCount = citations.filter(c => c.source.tier === 'SECONDARY').length;
    const tertiaryCount = citations.filter(c => c.source.tier === 'TERTIARY').length;

    // Calculate confidence based on citations
    const totalCitations = citations.length;
    const primaryRatio = totalCitations > 0 ? primaryCount / totalCitations : 0;

    // Calculate data freshness
    const now = new Date();
    const latestCitation = citations.reduce((latest, c) => {
      const retrieved = new Date(c.source.retrievedAt);
      return retrieved > latest ? retrieved : latest;
    }, new Date(0));

    const hoursSinceLatest = (now.getTime() - latestCitation.getTime()) / (1000 * 60 * 60);
    let freshness: string;
    if (hoursSinceLatest < 24) {
      freshness = 'FRESH';
    } else if (hoursSinceLatest < 168) {
      freshness = 'RECENT';
    } else {
      freshness = 'STALE';
    }

    return {
      confidence: 0.5 + (primaryRatio * 0.5), // 50-100% based on primary sources
      primarySourceCount: primaryCount,
      secondarySourceCount: secondaryCount,
      tertiarySourceCount: tertiaryCount,
      dataFreshness: freshness,
    };
  }

  /**
   * Validate the output meets minimum requirements
   */
  protected validateOutput(
    payload: TPayload,
    findings: Finding[],
    citations: Citation[],
    wordCount: number
  ): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (this.config.minWordCount && wordCount < this.config.minWordCount) {
      errors.push(`Word count ${wordCount} is below minimum ${this.config.minWordCount}`);
    }

    if (this.config.minFindings && findings.length < this.config.minFindings) {
      errors.push(`Finding count ${findings.length} is below minimum ${this.config.minFindings}`);
    }

    if (this.config.minCitations && citations.length < this.config.minCitations) {
      errors.push(`Citation count ${citations.length} is below minimum ${this.config.minCitations}`);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Execute the agent
   * This is the main entry point for agent execution
   */
  async execute(
    context: AgentContext,
    options: AgentExecutionOptions = {}
  ): Promise<AgentExecutionResult<TPayload>> {
    const startTime = Date.now();
    let turns = 0;

    try {
      // Build system prompt
      const systemPrompt = await this.buildSystemPrompt(context);

      // Get tools
      const tools = this.getTools();

      // Execute the agent using Claude Agent SDK
      // This is where the actual SDK integration happens
      const rawOutput = await this.executeWithSDK(
        systemPrompt,
        tools,
        context,
        options
      );

      turns = rawOutput.turns;

      // Parse output
      const payload = this.parseOutput(rawOutput.content, context);

      // Extract structured data
      const findings = this.extractFindings(payload, context);
      const claims = this.extractClaims(payload, context);
      const citations = this.extractCitations(payload, context);

      // Calculate word count
      const wordCount = rawOutput.content.split(/\s+/).length;

      // Calculate quality
      const quality = this.calculateQuality(payload, findings, citations);

      // Validate output
      const validation = this.validateOutput(payload, findings, citations, wordCount);
      if (!validation.valid) {
        return {
          success: false,
          error: `Output validation failed: ${validation.errors.join(', ')}`,
          durationMs: Date.now() - startTime,
          turns,
        };
      }

      // Build final output
      const output: AgentOutput<TPayload> = {
        agentId: this.config.id,
        agentName: this.config.name,
        symbol: context.symbol,
        timestamp: new Date().toISOString(),
        executionDurationMs: Date.now() - startTime,
        wordCount,
        payload,
        claimRegistry: claims,
        citations,
        quality,
      };

      return {
        success: true,
        output,
        durationMs: Date.now() - startTime,
        turns,
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        durationMs: Date.now() - startTime,
        turns,
      };
    }
  }

  /**
   * Execute using Claude Agent SDK
   * This method integrates with the actual SDK
   */
  protected async executeWithSDK(
    systemPrompt: string,
    tools: AgentTool[],
    context: AgentContext,
    options: AgentExecutionOptions
  ): Promise<{ content: string; turns: number }> {
    const client = getClaudeClient();

    // Build user message with context
    const userMessage = this.buildUserMessage(context);

    // Run the agent
    const result = await client.runAgent(
      systemPrompt,
      userMessage,
      tools,
      {
        model: options.model || this.config.model,
        maxTurns: options.maxTurns || this.config.maxTurns || 20,
        onToolCall: options.verbose
          ? (name, input) => console.log(`[${this.config.id}] Tool: ${name}`)
          : undefined,
      }
    );

    return {
      content: result.content,
      turns: result.turns,
    };
  }

  /**
   * Build user message for the agent
   */
  protected buildUserMessage(context: AgentContext): string {
    return `Please analyze ${context.symbol}${context.companyName ? ` (${context.companyName})` : ''} and provide your research findings.

Session ID: ${context.sessionId}
Pipeline: ${context.pipeline}
Phase: ${context.currentPhase}

Provide comprehensive findings with citations in the format specified in your instructions.`;
  }
}

/**
 * Create agent configuration from loaded prompt
 */
export function createAgentConfig(prompt: LoadedPrompt): AgentConfig {
  return {
    id: prompt.metadata.id,
    name: prompt.metadata.name,
    category: prompt.metadata.category,
    version: prompt.metadata.version,
    description: prompt.metadata.description || '',
    promptFile: prompt.filePath,
    requiredTools: (prompt.metadata.requiredTools || []).map(name => ({
      name: name as AgentConfig['requiredTools'][0]['name'],
      required: true,
      purpose: `Required by ${prompt.metadata.id}`,
    })),
    model: (prompt.metadata.model as ModelType) || 'claude-sonnet-4-5-20250929',
    minWordCount: prompt.metadata.minWordCount,
    minFindings: prompt.metadata.minFindings,
    minCitations: prompt.metadata.minCitations,
    maxTurns: prompt.metadata.maxTurns,
  };
}
