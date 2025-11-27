/**
 * Comparison Research Agents
 * CA01-CA04: Side-by-side comparison for COMPARISON pipeline
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Comparison research payload
 */
export interface ComparisonPayload {
  /** Companies being compared */
  companies: string[];

  /** Focus area */
  focusArea: string;

  /** Side-by-side metrics */
  metrics: Array<{
    metric: string;
    values: Record<string, string>;
    winner: string;
    significance: 'HIGH' | 'MEDIUM' | 'LOW';
  }>;

  /** Qualitative comparisons */
  qualitative: Array<{
    dimension: string;
    assessments: Record<string, { rating: number; notes: string }>;
    winner: string;
  }>;

  /** Overall ranking */
  ranking: Array<{
    symbol: string;
    score: number;
    strengths: string[];
    weaknesses: string[];
  }>;

  /** Recommendation */
  recommendation: {
    preferred: string;
    rationale: string;
    caveats: string[];
  };

  /** Analysis content */
  analysis: string;

  /** Word count */
  wordCount: number;

  /** Citations */
  citations: Citation[];
}

/**
 * Base Comparison Agent
 */
export abstract class ComparisonAgent extends BaseAgent<ComparisonPayload> {
  protected abstract readonly focusArea: string;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search for company comparison data',
        inputSchema: {
          type: 'object' as const,
          properties: { query: { type: 'string' } },
          required: ['query'],
        },
        run: async () => ({ results: [] }),
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): ComparisonPayload {
    const companies = this.parseCompanies(context.symbol);

    return {
      companies,
      focusArea: this.focusArea,
      metrics: this.extractMetrics(rawOutput, companies),
      qualitative: this.extractQualitative(rawOutput, companies),
      ranking: this.extractRanking(rawOutput, companies),
      recommendation: this.extractRecommendation(rawOutput, companies),
      analysis: rawOutput,
      wordCount: rawOutput.split(/\s+/).length,
      citations: [],
    };
  }

  protected parseCompanies(input: string): string[] {
    // Parse "NVDA vs AMD" format
    const vsMatch = input.match(/([A-Z]+)\s*vs\s*([A-Z]+)/i);
    if (vsMatch) {
      return [vsMatch[1].toUpperCase(), vsMatch[2].toUpperCase()];
    }
    // Parse comma-separated
    return input.split(/[,\s]+/).map(s => s.toUpperCase()).filter(s => s.length > 0);
  }

  protected extractMetrics(text: string, companies: string[]): ComparisonPayload['metrics'] {
    const metrics: ComparisonPayload['metrics'] = [];

    const metricNames = ['Revenue', 'Net Income', 'Gross Margin', 'P/E', 'Market Cap', 'Growth Rate'];
    for (const metric of metricNames) {
      const values: Record<string, string> = {};
      let maxVal = -Infinity;
      let winner = '';

      for (const company of companies) {
        const pattern = new RegExp(`${company}[:\\s]+${metric}[:\\s]+([\\d.]+[BMT%]?)`, 'i');
        const match = text.match(pattern);
        if (match) {
          values[company] = match[1];
          const numVal = parseFloat(match[1]);
          if (numVal > maxVal) {
            maxVal = numVal;
            winner = company;
          }
        }
      }

      if (Object.keys(values).length > 0) {
        metrics.push({ metric, values, winner, significance: 'MEDIUM' });
      }
    }

    return metrics;
  }

  protected extractQualitative(text: string, companies: string[]): ComparisonPayload['qualitative'] {
    const qualitative: ComparisonPayload['qualitative'] = [];

    const dimensions = ['Management', 'Moat', 'Innovation', 'Execution', 'Culture'];
    for (const dimension of dimensions) {
      const assessments: Record<string, { rating: number; notes: string }> = {};
      let maxRating = 0;
      let winner = '';

      for (const company of companies) {
        const pattern = new RegExp(`${company}[:\\s]+${dimension}[:\\s]+(\\d+)`, 'i');
        const match = text.match(pattern);
        if (match) {
          const rating = parseInt(match[1], 10);
          assessments[company] = { rating, notes: '' };
          if (rating > maxRating) {
            maxRating = rating;
            winner = company;
          }
        }
      }

      if (Object.keys(assessments).length > 0) {
        qualitative.push({ dimension, assessments, winner });
      }
    }

    return qualitative;
  }

  protected extractRanking(text: string, companies: string[]): ComparisonPayload['ranking'] {
    return companies.map((symbol, i) => ({
      symbol,
      score: 100 - i * 10, // Default scoring
      strengths: [],
      weaknesses: [],
    }));
  }

  protected extractRecommendation(text: string, companies: string[]): ComparisonPayload['recommendation'] {
    let preferred = companies[0];

    // Look for explicit recommendation
    for (const company of companies) {
      if (new RegExp(`prefer\\s+${company}|${company}\\s+(?:is\\s+)?(?:the\\s+)?(?:better|winner)`, 'i').test(text)) {
        preferred = company;
        break;
      }
    }

    return {
      preferred,
      rationale: 'Based on comprehensive comparison analysis',
      caveats: [],
    };
  }

  protected extractFindings(payload: ComparisonPayload, context: AgentContext): Finding[] {
    const findings: Finding[] = [];

    findings.push({
      findingId: `${this.config.id}-F1`,
      agentId: this.config.id,
      category: 'COMPARISON' as FindingCategory,
      significance: 'HIGH',
      title: `Comparison: ${payload.recommendation.preferred} preferred`,
      summary: `In ${this.focusArea} comparison, ${payload.recommendation.preferred} is the preferred choice`,
      detail: payload.recommendation.rationale,
      citations: [],
      confidence: 0.75,
      timestamp: new Date().toISOString(),
      tags: ['comparison', this.focusArea],
    });

    return findings;
  }

  protected extractClaims(payload: ComparisonPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: ComparisonPayload, context: AgentContext): Citation[] {
    return payload.citations;
  }
}

// CA01-CA04 Agent Classes
class CA01Agent extends ComparisonAgent {
  protected readonly focusArea = 'fundamentals';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CA01', name: 'Fundamentals Comparison', category: 'comparison', version: '1.0.0', description: 'Compares fundamental metrics side-by-side', promptFile: 'comparison/CA01-fundamentals.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search fundamental data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CA02Agent extends ComparisonAgent {
  protected readonly focusArea = 'valuation';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CA02', name: 'Valuation Comparison', category: 'comparison', version: '1.0.0', description: 'Compares valuation multiples and fair value', promptFile: 'comparison/CA02-valuation.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search valuation data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CA03Agent extends ComparisonAgent {
  protected readonly focusArea = 'competitive';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CA03', name: 'Competitive Comparison', category: 'comparison', version: '1.0.0', description: 'Compares competitive positioning and moats', promptFile: 'comparison/CA03-competitive.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search competitive data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CA04Agent extends ComparisonAgent {
  protected readonly focusArea = 'risk';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CA04', name: 'Risk Comparison', category: 'comparison', version: '1.0.0', description: 'Compares risk profiles and downside scenarios', promptFile: 'comparison/CA04-risk.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search risk data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

/**
 * Create comparison agent by ID
 */
export function createComparisonAgent(agentId: string, promptLoader?: PromptLoader): ComparisonAgent | null {
  switch (agentId) {
    case 'CA01': return new CA01Agent(promptLoader);
    case 'CA02': return new CA02Agent(promptLoader);
    case 'CA03': return new CA03Agent(promptLoader);
    case 'CA04': return new CA04Agent(promptLoader);
    default: return null;
  }
}

/**
 * Get all comparison agent IDs
 */
export function getComparisonAgentIds(): string[] {
  return ['CA01', 'CA02', 'CA03', 'CA04'];
}

// ComparisonAgent already exported above
