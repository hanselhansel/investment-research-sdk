/**
 * Sector Expert Agents
 * S01-S05: Crypto, AI, Macro, Value, Semiconductor specialists
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory, NonObviousInsight } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Sector expert analysis payload
 */
export interface SectorExpertPayload {
  /** Sector specialty */
  sector: 'CRYPTO' | 'AI' | 'MACRO' | 'VALUE' | 'SEMICONDUCTOR';

  /** Sector relevance score for the stock */
  relevanceScore: number;

  /** Sector-specific analysis */
  analysis: string;

  /** Key sector dynamics affecting the stock */
  sectorDynamics: Array<{
    dynamic: string;
    impact: 'TAILWIND' | 'HEADWIND' | 'NEUTRAL';
    magnitude: 'HIGH' | 'MEDIUM' | 'LOW';
  }>;

  /** Sector-specific metrics */
  metrics: Array<{
    name: string;
    value: string;
    benchmark: string;
    assessment: 'ABOVE' | 'AT' | 'BELOW';
  }>;

  /** Sector outlook */
  outlook: {
    timeframe: string;
    sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    catalysts: string[];
    risks: string[];
  };

  /** Non-obvious insights from sector perspective */
  insights: NonObviousInsight[];

  /** Word count */
  wordCount: number;
}

/**
 * Base Sector Expert Agent
 */
export abstract class SectorExpertAgent extends BaseAgent<SectorExpertPayload> {
  protected abstract readonly sectorFocus: SectorExpertPayload['sector'];

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): SectorExpertPayload {
    const relevanceScore = this.extractRelevanceScore(rawOutput);
    const sectorDynamics = this.extractSectorDynamics(rawOutput);
    const metrics = this.extractMetrics(rawOutput);
    const outlook = this.extractOutlook(rawOutput);
    const insights = this.extractInsights(rawOutput);

    return {
      sector: this.sectorFocus,
      relevanceScore,
      analysis: rawOutput,
      sectorDynamics,
      metrics,
      outlook,
      insights,
      wordCount: rawOutput.split(/\s+/).length,
    };
  }

  protected extractRelevanceScore(text: string): number {
    const match = text.match(/relevance[:\s]+(\d+(?:\.\d+)?)/i);
    if (match) {
      const score = parseFloat(match[1]);
      return score > 1 ? score / 100 : score;
    }
    return 0.7;
  }

  protected extractSectorDynamics(text: string): SectorExpertPayload['sectorDynamics'] {
    const dynamics: SectorExpertPayload['sectorDynamics'] = [];

    const tailwindMatches = Array.from(text.matchAll(/tailwind[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of tailwindMatches) {
      dynamics.push({
        dynamic: match[1].trim(),
        impact: 'TAILWIND',
        magnitude: 'MEDIUM',
      });
    }

    const headwindMatches = Array.from(text.matchAll(/headwind[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of headwindMatches) {
      dynamics.push({
        dynamic: match[1].trim(),
        impact: 'HEADWIND',
        magnitude: 'MEDIUM',
      });
    }

    return dynamics;
  }

  protected extractMetrics(text: string): SectorExpertPayload['metrics'] {
    const metrics: SectorExpertPayload['metrics'] = [];

    const metricMatches = Array.from(text.matchAll(/(\w+)[:\s]+(\d+(?:\.\d+)?%?)\s*(?:vs|benchmark)[:\s]*(\d+(?:\.\d+)?%?)/gi));
    for (const match of metricMatches) {
      const value = parseFloat(match[2]);
      const benchmark = parseFloat(match[3]);
      metrics.push({
        name: match[1],
        value: match[2],
        benchmark: match[3],
        assessment: value > benchmark ? 'ABOVE' : value < benchmark ? 'BELOW' : 'AT',
      });
    }

    return metrics;
  }

  protected extractOutlook(text: string): SectorExpertPayload['outlook'] {
    let sentiment: SectorExpertPayload['outlook']['sentiment'] = 'NEUTRAL';

    if (/bullish|positive|optimistic/i.test(text)) sentiment = 'BULLISH';
    else if (/bearish|negative|pessimistic/i.test(text)) sentiment = 'BEARISH';

    const catalysts: string[] = [];
    const catalystMatches = Array.from(text.matchAll(/catalyst[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of catalystMatches) {
      catalysts.push(match[1].trim());
    }

    const risks: string[] = [];
    const riskMatches = Array.from(text.matchAll(/(?:sector\s*)?risk[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of riskMatches) {
      risks.push(match[1].trim());
    }

    return {
      timeframe: '12 months',
      sentiment,
      catalysts,
      risks,
    };
  }

  protected extractInsights(text: string): NonObviousInsight[] {
    const insights: NonObviousInsight[] = [];

    const insightMatches = Array.from(text.matchAll(/(?:non-obvious|insight|surprising)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of insightMatches) {
      insights.push({
        noiId: `NOI-${this.sectorFocus}-${insights.length + 1}`,
        category: 'COMPETITIVE',
        insight: match[1].trim(),
        evidence: [],
        actionability: '',
        testability: '',
        surpriseFactor: 7,
        confidenceScore: 0.7,
        citations: [],
      });
    }

    return insights;
  }

  protected extractFindings(payload: SectorExpertPayload, context: AgentContext): Finding[] {
    const findings: Finding[] = [];

    // Main sector analysis finding
    findings.push({
      findingId: `${this.config.id}-F1`,
      agentId: this.config.id,
      category: 'SECTOR' as FindingCategory,
      significance: payload.relevanceScore > 0.7 ? 'HIGH' : 'MEDIUM',
      title: `${this.sectorFocus} Expert: ${payload.outlook.sentiment} outlook`,
      summary: `${this.sectorFocus} sector relevance: ${(payload.relevanceScore * 100).toFixed(0)}%`,
      detail: payload.analysis.slice(0, 500),
      citations: [],
      confidence: payload.relevanceScore,
      timestamp: new Date().toISOString(),
      tags: [this.sectorFocus.toLowerCase()],
    });

    // Insight findings
    for (let i = 0; i < payload.insights.length; i++) {
      findings.push({
        findingId: `${this.config.id}-F${i + 2}`,
        agentId: this.config.id,
        category: 'SECTOR' as FindingCategory,
        significance: 'MEDIUM',
        title: `NOI: ${payload.insights[i].insight.slice(0, 50)}`,
        summary: payload.insights[i].insight,
        detail: payload.insights[i].insight,
        citations: [],
        confidence: payload.insights[i].confidenceScore,
        timestamp: new Date().toISOString(),
        tags: ['NOI', this.sectorFocus.toLowerCase()],
      });
    }

    return findings;
  }

  protected extractClaims(payload: SectorExpertPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: SectorExpertPayload, context: AgentContext): Citation[] {
    return [];
  }
}

/**
 * S01: Crypto Expert
 */
class S01CryptoExpertAgent extends SectorExpertAgent {
  protected readonly sectorFocus = 'CRYPTO' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'S01',
        name: 'Crypto Expert',
        category: 'sector-expert',
        version: '1.0.0',
        description: 'Analyzes crypto/blockchain exposure, tokenomics, regulatory risk',
        promptFile: 'sector/S01-crypto-expert.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * S02: AI Expert
 */
class S02AIExpertAgent extends SectorExpertAgent {
  protected readonly sectorFocus = 'AI' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'S02',
        name: 'AI Expert',
        category: 'sector-expert',
        version: '1.0.0',
        description: 'Analyzes AI capabilities, compute infrastructure, model economics',
        promptFile: 'sector/S02-ai-expert.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * S03: Macro Expert
 */
class S03MacroExpertAgent extends SectorExpertAgent {
  protected readonly sectorFocus = 'MACRO' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'S03',
        name: 'Macro Expert',
        category: 'sector-expert',
        version: '1.0.0',
        description: 'Analyzes macro sensitivity, rate exposure, economic cycle position',
        promptFile: 'sector/S03-macro-expert.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * S04: Value Expert
 */
class S04ValueExpertAgent extends SectorExpertAgent {
  protected readonly sectorFocus = 'VALUE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'S04',
        name: 'Value Expert',
        category: 'sector-expert',
        version: '1.0.0',
        description: 'Evaluates intrinsic value, margin of safety, capital allocation',
        promptFile: 'sector/S04-value-expert.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * S05: Semiconductor Expert
 */
class S05SemiconductorExpertAgent extends SectorExpertAgent {
  protected readonly sectorFocus = 'SEMICONDUCTOR' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'S05',
        name: 'Semiconductor Expert',
        category: 'sector-expert',
        version: '1.0.0',
        description: 'Analyzes chip design, fab capacity, supply chain, end markets',
        promptFile: 'sector/S05-semiconductor-expert.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * Create sector expert agent by ID
 */
export function createSectorExpertAgent(agentId: string, promptLoader?: PromptLoader): SectorExpertAgent | null {
  switch (agentId) {
    case 'S01':
      return new S01CryptoExpertAgent(promptLoader);
    case 'S02':
      return new S02AIExpertAgent(promptLoader);
    case 'S03':
      return new S03MacroExpertAgent(promptLoader);
    case 'S04':
      return new S04ValueExpertAgent(promptLoader);
    case 'S05':
      return new S05SemiconductorExpertAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all sector expert agent IDs
 */
export function getSectorExpertAgentIds(): string[] {
  return ['S01', 'S02', 'S03', 'S04', 'S05'];
}

/**
 * Select appropriate sector expert for a stock
 */
export function selectSectorExpert(symbol: string, sector?: string): string {
  // Default mapping based on common patterns
  const sectorMap: Record<string, string> = {
    'COIN': 'S01',
    'MSTR': 'S01',
    'NVDA': 'S05',
    'AMD': 'S05',
    'INTC': 'S05',
    'MU': 'S05',
    'MSFT': 'S02',
    'GOOG': 'S02',
    'META': 'S02',
    'BRK.B': 'S04',
    'JPM': 'S03',
    'GS': 'S03',
  };

  return sectorMap[symbol] || 'S02'; // Default to AI expert
}

// SectorExpertAgent already exported above
