/**
 * Perspective Agents
 * P01-P05: Buy-Side, Sell-Side, Contrarian, Long-Term, Short-Term
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Perspective analysis payload
 */
export interface PerspectivePayload {
  /** Perspective type */
  perspective: 'BUY_SIDE' | 'SELL_SIDE' | 'CONTRARIAN' | 'LONG_TERM' | 'SHORT_TERM';

  /** Analysis content */
  analysis: string;

  /** Rating/recommendation */
  rating: {
    action: 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';
    confidence: number;
  };

  /** Key factors driving the rating */
  keyFactors: Array<{
    factor: string;
    impact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
    weight: number;
  }>;

  /** Price target (if applicable) */
  priceTarget?: {
    value: number;
    timeframe: string;
    upside: number;
  };

  /** Position sizing recommendation */
  positionSizing?: {
    tier: 'FULL' | 'HALF' | 'STARTER' | 'AVOID';
    maxWeight: number;
    rationale: string;
  };

  /** Word count */
  wordCount: number;
}

/**
 * Base Perspective Agent
 */
export abstract class PerspectiveAgent extends BaseAgent<PerspectivePayload> {
  protected abstract readonly perspectiveType: PerspectivePayload['perspective'];

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [];
  }

  protected parseOutput(rawOutput: string, _context: AgentContext): PerspectivePayload {
    const rating = this.extractRating(rawOutput);
    const keyFactors = this.extractKeyFactors(rawOutput);
    const priceTarget = this.extractPriceTarget(rawOutput);
    const positionSizing = this.extractPositionSizing(rawOutput);

    return {
      perspective: this.perspectiveType,
      analysis: rawOutput,
      rating,
      keyFactors,
      priceTarget,
      positionSizing,
      wordCount: rawOutput.split(/\s+/).length,
    };
  }

  protected extractRating(text: string): PerspectivePayload['rating'] {
    let action: PerspectivePayload['rating']['action'] = 'HOLD';

    if (/strong\s*buy/i.test(text)) action = 'STRONG_BUY';
    else if (/\bbuy\b/i.test(text)) action = 'BUY';
    else if (/strong\s*sell/i.test(text)) action = 'STRONG_SELL';
    else if (/\bsell\b/i.test(text)) action = 'SELL';

    const confMatch = text.match(/confidence[:\s]+(\d+)/i);
    const confidence = confMatch ? parseInt(confMatch[1], 10) / 100 : 0.7;

    return { action, confidence };
  }

  protected extractKeyFactors(text: string): PerspectivePayload['keyFactors'] {
    const factors: PerspectivePayload['keyFactors'] = [];

    const positiveMatches = Array.from(text.matchAll(/(?:positive|bullish|strength)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of positiveMatches) {
      factors.push({ factor: match[1].trim(), impact: 'POSITIVE', weight: 0.3 });
    }

    const negativeMatches = Array.from(text.matchAll(/(?:negative|bearish|weakness|risk)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of negativeMatches) {
      factors.push({ factor: match[1].trim(), impact: 'NEGATIVE', weight: 0.3 });
    }

    return factors;
  }

  protected extractPriceTarget(text: string): PerspectivePayload['priceTarget'] | undefined {
    const targetMatch = text.match(/price\s*target[:\s]+\$?(\d+(?:\.\d+)?)/i);
    if (!targetMatch) return undefined;

    const value = parseFloat(targetMatch[1]);
    const upsideMatch = text.match(/upside[:\s]+(\d+(?:\.\d+)?)/i);
    const upside = upsideMatch ? parseFloat(upsideMatch[1]) : 0;

    return {
      value,
      timeframe: '12 months',
      upside,
    };
  }

  protected extractPositionSizing(text: string): PerspectivePayload['positionSizing'] | undefined {
    let tier: 'FULL' | 'HALF' | 'STARTER' | 'AVOID' = 'STARTER';

    if (/full\s*position/i.test(text)) tier = 'FULL';
    else if (/half\s*position/i.test(text)) tier = 'HALF';
    else if (/avoid/i.test(text)) tier = 'AVOID';

    const weightMatch = text.match(/(?:max|weight)[:\s]+(\d+(?:\.\d+)?)/i);
    const maxWeight = weightMatch ? parseFloat(weightMatch[1]) : 3;

    return {
      tier,
      maxWeight,
      rationale: 'Based on risk/reward analysis',
    };
  }

  protected extractFindings(payload: PerspectivePayload, context: AgentContext): Finding[] {
    return [{
      findingId: `${this.config.id}-F1`,
      agentId: this.config.id,
      category: 'PERSPECTIVE' as FindingCategory,
      significance: 'HIGH',
      title: `${this.perspectiveType} rates ${context.symbol} as ${payload.rating.action}`,
      summary: `${payload.perspective} perspective: ${payload.rating.action} with ${(payload.rating.confidence * 100).toFixed(0)}% confidence`,
      detail: payload.analysis.slice(0, 500),
      citations: [],
      confidence: payload.rating.confidence,
      timestamp: new Date().toISOString(),
      tags: [this.perspectiveType.toLowerCase()],
    }];
  }

  protected extractClaims(_payload: PerspectivePayload, _context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(_payload: PerspectivePayload, _context: AgentContext): Citation[] {
    return [];
  }
}

/**
 * P01: Buy-Side Analyst
 */
class P01BuySideAgent extends PerspectiveAgent {
  protected readonly perspectiveType = 'BUY_SIDE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'P01',
        name: 'Buy-Side Analyst',
        category: 'perspective',
        version: '1.0.0',
        description: 'Evaluates quality tier and position sizing from buy-side perspective',
        promptFile: 'perspective/P01-buy-side.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * P02: Sell-Side Analyst
 */
class P02SellSideAgent extends PerspectiveAgent {
  protected readonly perspectiveType = 'SELL_SIDE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'P02',
        name: 'Sell-Side Analyst',
        category: 'perspective',
        version: '1.0.0',
        description: 'Provides rating and price target from sell-side perspective',
        promptFile: 'perspective/P02-sell-side.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * P03: Contrarian Analyst
 */
class P03ContrarianAgent extends PerspectiveAgent {
  protected readonly perspectiveType = 'CONTRARIAN' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'P03',
        name: 'Contrarian Analyst',
        category: 'perspective',
        version: '1.0.0',
        description: 'Challenges consensus and identifies contrarian opportunities',
        promptFile: 'perspective/P03-contrarian.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * P04: Long-Term Analyst
 */
class P04LongTermAgent extends PerspectiveAgent {
  protected readonly perspectiveType = 'LONG_TERM' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'P04',
        name: 'Long-Term Analyst',
        category: 'perspective',
        version: '1.0.0',
        description: 'Evaluates 10-year view, moat durability, and compounding potential',
        promptFile: 'perspective/P04-long-term.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * P05: Short-Term Analyst
 */
class P05ShortTermAgent extends PerspectiveAgent {
  protected readonly perspectiveType = 'SHORT_TERM' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'P05',
        name: 'Short-Term Analyst',
        category: 'perspective',
        version: '1.0.0',
        description: 'Identifies entry/exit levels and near-term catalysts',
        promptFile: 'perspective/P05-short-term.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * Create perspective agent by ID
 */
export function createPerspectiveAgent(agentId: string, promptLoader?: PromptLoader): PerspectiveAgent | null {
  switch (agentId) {
    case 'P01':
      return new P01BuySideAgent(promptLoader);
    case 'P02':
      return new P02SellSideAgent(promptLoader);
    case 'P03':
      return new P03ContrarianAgent(promptLoader);
    case 'P04':
      return new P04LongTermAgent(promptLoader);
    case 'P05':
      return new P05ShortTermAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all perspective agent IDs
 */
export function getPerspectiveAgentIds(): string[] {
  return ['P01', 'P02', 'P03', 'P04', 'P05'];
}

// PerspectiveAgent already exported above
