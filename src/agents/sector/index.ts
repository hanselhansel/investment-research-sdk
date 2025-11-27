/**
 * Sector Research Agents
 * SR01-SR08: Sector-level research for SECTOR pipeline
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Sector research payload
 */
export interface SectorResearchPayload {
  /** Sector being analyzed */
  sector: string;

  /** Research focus area */
  focusArea: string;

  /** Key findings */
  keyFindings: string[];

  /** Sector metrics */
  metrics: Array<{
    name: string;
    value: string;
    trend: 'UP' | 'DOWN' | 'FLAT';
    significance: string;
  }>;

  /** Top companies in sector */
  topCompanies: Array<{
    symbol: string;
    name: string;
    marketShare?: number;
    assessment: string;
  }>;

  /** Sector outlook */
  outlook: {
    rating: 'OVERWEIGHT' | 'NEUTRAL' | 'UNDERWEIGHT';
    rationale: string;
    catalysts: string[];
    risks: string[];
  };

  /** Analysis content */
  analysis: string;

  /** Word count */
  wordCount: number;

  /** Citations */
  citations: Citation[];
}

/**
 * Base Sector Research Agent
 */
export abstract class SectorResearchAgent extends BaseAgent<SectorResearchPayload> {
  protected abstract readonly focusArea: string;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search for sector information',
        inputSchema: {
          type: 'object' as const,
          properties: {
            query: { type: 'string', description: 'Search query' },
          },
          required: ['query'],
        },
        run: async (_input: unknown) => ({ results: [] }),
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): SectorResearchPayload {
    return {
      sector: context.symbol,
      focusArea: this.focusArea,
      keyFindings: this.extractKeyFindings(rawOutput),
      metrics: this.extractMetrics(rawOutput),
      topCompanies: this.extractTopCompanies(rawOutput),
      outlook: this.extractOutlook(rawOutput),
      analysis: rawOutput,
      wordCount: rawOutput.split(/\s+/).length,
      citations: [],
    };
  }

  protected extractKeyFindings(text: string): string[] {
    const findings: string[] = [];
    const matches = Array.from(text.matchAll(/(?:finding|key point|insight)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of matches) {
      findings.push(match[1].trim());
    }
    return findings;
  }

  protected extractMetrics(text: string): SectorResearchPayload['metrics'] {
    const metrics: SectorResearchPayload['metrics'] = [];
    const matches = Array.from(text.matchAll(/(\w+(?:\s+\w+)?)[:\s]+(\d+(?:\.\d+)?%?)\s*(?:\(([^)]+)\))?/g));
    for (const match of matches) {
      metrics.push({
        name: match[1],
        value: match[2],
        trend: 'FLAT',
        significance: match[3] || '',
      });
    }
    return metrics.slice(0, 10);
  }

  protected extractTopCompanies(text: string): SectorResearchPayload['topCompanies'] {
    const companies: SectorResearchPayload['topCompanies'] = [];
    const matches = Array.from(text.matchAll(/([A-Z]{1,5})\s*[-:]\s*(.+?)(?:\n|$)/g));
    for (const match of matches) {
      companies.push({
        symbol: match[1],
        name: match[2].trim(),
        assessment: '',
      });
    }
    return companies.slice(0, 10);
  }

  protected extractOutlook(text: string): SectorResearchPayload['outlook'] {
    let rating: SectorResearchPayload['outlook']['rating'] = 'NEUTRAL';
    if (/overweight|bullish|positive/i.test(text)) rating = 'OVERWEIGHT';
    else if (/underweight|bearish|negative/i.test(text)) rating = 'UNDERWEIGHT';

    const catalysts: string[] = [];
    const catalystMatches = Array.from(text.matchAll(/catalyst[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of catalystMatches) catalysts.push(match[1].trim());

    const risks: string[] = [];
    const riskMatches = Array.from(text.matchAll(/risk[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of riskMatches) risks.push(match[1].trim());

    return { rating, rationale: '', catalysts, risks };
  }

  protected extractFindings(payload: SectorResearchPayload, context: AgentContext): Finding[] {
    return payload.keyFindings.map((finding, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: 'SECTOR' as FindingCategory,
      significance: 'MEDIUM',
      title: finding.slice(0, 100),
      summary: finding,
      detail: finding,
      citations: [],
      confidence: 0.75,
      timestamp: new Date().toISOString(),
      tags: ['sector', this.focusArea],
    }));
  }

  protected extractClaims(payload: SectorResearchPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: SectorResearchPayload, context: AgentContext): Citation[] {
    return payload.citations;
  }
}

// SR01-SR08 Agent Definitions
const SECTOR_AGENTS: Array<{
  id: string;
  name: string;
  focusArea: string;
  description: string;
}> = [
  { id: 'SR01', name: 'Sector Fundamentals', focusArea: 'fundamentals', description: 'Analyzes sector-wide fundamentals, growth rates, margins' },
  { id: 'SR02', name: 'Sector Valuation', focusArea: 'valuation', description: 'Compares sector valuation multiples and historical ranges' },
  { id: 'SR03', name: 'Sector Trends', focusArea: 'trends', description: 'Identifies secular trends and structural shifts' },
  { id: 'SR04', name: 'Sector Catalysts', focusArea: 'catalysts', description: 'Maps near-term and long-term catalysts' },
  { id: 'SR05', name: 'Competitive Landscape', focusArea: 'competition', description: 'Analyzes market share dynamics and competitive positioning' },
  { id: 'SR06', name: 'Regulatory Environment', focusArea: 'regulatory', description: 'Tracks regulatory changes and policy impacts' },
  { id: 'SR07', name: 'Supply Chain', focusArea: 'supply_chain', description: 'Analyzes supply chain dynamics and bottlenecks' },
  { id: 'SR08', name: 'Sector Sentiment', focusArea: 'sentiment', description: 'Tracks institutional positioning and sentiment indicators' },
];

// Generate agent classes dynamically
class SR01Agent extends SectorResearchAgent {
  protected readonly focusArea = 'fundamentals';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR01', name: 'Sector Fundamentals', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[0].description, promptFile: 'sector/SR01-fundamentals.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search sector data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR02Agent extends SectorResearchAgent {
  protected readonly focusArea = 'valuation';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR02', name: 'Sector Valuation', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[1].description, promptFile: 'sector/SR02-valuation.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search valuation data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR03Agent extends SectorResearchAgent {
  protected readonly focusArea = 'trends';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR03', name: 'Sector Trends', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[2].description, promptFile: 'sector/SR03-trends.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search trend data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR04Agent extends SectorResearchAgent {
  protected readonly focusArea = 'catalysts';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR04', name: 'Sector Catalysts', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[3].description, promptFile: 'sector/SR04-catalysts.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search catalyst news' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR05Agent extends SectorResearchAgent {
  protected readonly focusArea = 'competition';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR05', name: 'Competitive Landscape', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[4].description, promptFile: 'sector/SR05-competition.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search competitive data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR06Agent extends SectorResearchAgent {
  protected readonly focusArea = 'regulatory';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR06', name: 'Regulatory Environment', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[5].description, promptFile: 'sector/SR06-regulatory.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search regulatory news' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR07Agent extends SectorResearchAgent {
  protected readonly focusArea = 'supply_chain';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR07', name: 'Supply Chain', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[6].description, promptFile: 'sector/SR07-supply-chain.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search supply chain data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SR08Agent extends SectorResearchAgent {
  protected readonly focusArea = 'sentiment';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SR08', name: 'Sector Sentiment', category: 'sector', version: '1.0.0', description: SECTOR_AGENTS[7].description, promptFile: 'sector/SR08-sentiment.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search sentiment data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

/**
 * Create sector research agent by ID
 */
export function createSectorResearchAgent(agentId: string, promptLoader?: PromptLoader): SectorResearchAgent | null {
  switch (agentId) {
    case 'SR01': return new SR01Agent(promptLoader);
    case 'SR02': return new SR02Agent(promptLoader);
    case 'SR03': return new SR03Agent(promptLoader);
    case 'SR04': return new SR04Agent(promptLoader);
    case 'SR05': return new SR05Agent(promptLoader);
    case 'SR06': return new SR06Agent(promptLoader);
    case 'SR07': return new SR07Agent(promptLoader);
    case 'SR08': return new SR08Agent(promptLoader);
    default: return null;
  }
}

/**
 * Get all sector research agent IDs
 */
export function getSectorResearchAgentIds(): string[] {
  return SECTOR_AGENTS.map(a => a.id);
}

// SectorResearchAgent already exported above
