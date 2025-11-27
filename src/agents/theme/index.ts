/**
 * Theme Research Agents
 * TR01-TR06: Theme-level research for THEME pipeline
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Theme research payload
 */
export interface ThemeResearchPayload {
  /** Theme being analyzed */
  theme: string;

  /** Research focus area */
  focusArea: string;

  /** Total Addressable Market */
  tam?: {
    current: number;
    projected: number;
    cagr: number;
    year: number;
  };

  /** Theme purity scores for companies */
  purityScores: Array<{
    symbol: string;
    score: number;
    exposure: string;
  }>;

  /** Theme momentum indicators */
  momentum: {
    searchTrend: 'ACCELERATING' | 'STABLE' | 'DECELERATING';
    investmentFlow: 'INFLOW' | 'NEUTRAL' | 'OUTFLOW';
    mediaAttention: 'HIGH' | 'MEDIUM' | 'LOW';
  };

  /** Theme risks */
  risks: Array<{
    risk: string;
    probability: 'HIGH' | 'MEDIUM' | 'LOW';
    impact: 'HIGH' | 'MEDIUM' | 'LOW';
    mitigation: string;
  }>;

  /** Analysis content */
  analysis: string;

  /** Word count */
  wordCount: number;

  /** Citations */
  citations: Citation[];
}

/**
 * Base Theme Research Agent
 */
export abstract class ThemeResearchAgent extends BaseAgent<ThemeResearchPayload> {
  protected abstract readonly focusArea: string;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search for theme information',
        inputSchema: {
          type: 'object' as const,
          properties: { query: { type: 'string' } },
          required: ['query'],
        },
        run: async () => ({ results: [] }),
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): ThemeResearchPayload {
    return {
      theme: context.symbol,
      focusArea: this.focusArea,
      tam: this.extractTAM(rawOutput),
      purityScores: this.extractPurityScores(rawOutput),
      momentum: this.extractMomentum(rawOutput),
      risks: this.extractRisks(rawOutput),
      analysis: rawOutput,
      wordCount: rawOutput.split(/\s+/).length,
      citations: [],
    };
  }

  protected extractTAM(text: string): ThemeResearchPayload['tam'] | undefined {
    const tamMatch = text.match(/TAM[:\s]+\$?(\d+(?:\.\d+)?)\s*(B|T|billion|trillion)/i);
    if (!tamMatch) return undefined;

    const multiplier = /T|trillion/i.test(tamMatch[2]) ? 1e12 : 1e9;
    const current = parseFloat(tamMatch[1]) * multiplier;

    const cagrMatch = text.match(/CAGR[:\s]+(\d+(?:\.\d+)?)/i);
    const cagr = cagrMatch ? parseFloat(cagrMatch[1]) : 15;

    return { current, projected: current * Math.pow(1 + cagr / 100, 5), cagr, year: new Date().getFullYear() + 5 };
  }

  protected extractPurityScores(text: string): ThemeResearchPayload['purityScores'] {
    const scores: ThemeResearchPayload['purityScores'] = [];
    const matches = Array.from(text.matchAll(/([A-Z]{1,5})[:\s]+(\d+)%?\s*(?:purity|exposure)/gi));
    for (const match of matches) {
      scores.push({ symbol: match[1], score: parseInt(match[2], 10), exposure: 'Direct' });
    }
    return scores;
  }

  protected extractMomentum(text: string): ThemeResearchPayload['momentum'] {
    return {
      searchTrend: /accelerat/i.test(text) ? 'ACCELERATING' : /decelerat/i.test(text) ? 'DECELERATING' : 'STABLE',
      investmentFlow: /inflow/i.test(text) ? 'INFLOW' : /outflow/i.test(text) ? 'OUTFLOW' : 'NEUTRAL',
      mediaAttention: /high\s*(?:media|attention)/i.test(text) ? 'HIGH' : /low\s*(?:media|attention)/i.test(text) ? 'LOW' : 'MEDIUM',
    };
  }

  protected extractRisks(text: string): ThemeResearchPayload['risks'] {
    const risks: ThemeResearchPayload['risks'] = [];
    const matches = Array.from(text.matchAll(/risk[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of matches) {
      risks.push({ risk: match[1].trim(), probability: 'MEDIUM', impact: 'MEDIUM', mitigation: '' });
    }
    return risks;
  }

  protected extractFindings(payload: ThemeResearchPayload, context: AgentContext): Finding[] {
    const findings: Finding[] = [];
    if (payload.tam) {
      findings.push({
        findingId: `${this.config.id}-F1`,
        agentId: this.config.id,
        category: 'THEME' as FindingCategory,
        significance: 'HIGH',
        title: `${payload.theme} TAM: $${(payload.tam.current / 1e9).toFixed(0)}B`,
        summary: `Theme TAM growing at ${payload.tam.cagr}% CAGR`,
        detail: payload.analysis.slice(0, 500),
        citations: [],
        confidence: 0.75,
        timestamp: new Date().toISOString(),
        tags: ['theme', 'tam'],
      });
    }
    return findings;
  }

  protected extractClaims(payload: ThemeResearchPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: ThemeResearchPayload, context: AgentContext): Citation[] {
    return payload.citations;
  }
}

// TR01-TR06 Agent Classes
class TR01Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'tam';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR01', name: 'Theme TAM Analysis', category: 'theme', version: '1.0.0', description: 'Analyzes Total Addressable Market size and growth', promptFile: 'theme/TR01-tam.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search TAM data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TR02Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'purity';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR02', name: 'Theme Purity Scoring', category: 'theme', version: '1.0.0', description: 'Scores companies by theme exposure purity', promptFile: 'theme/TR02-purity.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search company exposures' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TR03Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'momentum';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR03', name: 'Theme Momentum', category: 'theme', version: '1.0.0', description: 'Tracks theme momentum and investment flows', promptFile: 'theme/TR03-momentum.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search momentum data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TR04Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'risks';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR04', name: 'Theme Risks', category: 'theme', version: '1.0.0', description: 'Identifies theme-specific risks and challenges', promptFile: 'theme/TR04-risks.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search risk factors' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TR05Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'winners';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR05', name: 'Theme Winners', category: 'theme', version: '1.0.0', description: 'Identifies likely winners and beneficiaries', promptFile: 'theme/TR05-winners.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search theme leaders' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TR06Agent extends ThemeResearchAgent {
  protected readonly focusArea = 'timeline';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TR06', name: 'Theme Timeline', category: 'theme', version: '1.0.0', description: 'Maps theme maturity and adoption timeline', promptFile: 'theme/TR06-timeline.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search adoption data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

/**
 * Create theme research agent by ID
 */
export function createThemeResearchAgent(agentId: string, promptLoader?: PromptLoader): ThemeResearchAgent | null {
  switch (agentId) {
    case 'TR01': return new TR01Agent(promptLoader);
    case 'TR02': return new TR02Agent(promptLoader);
    case 'TR03': return new TR03Agent(promptLoader);
    case 'TR04': return new TR04Agent(promptLoader);
    case 'TR05': return new TR05Agent(promptLoader);
    case 'TR06': return new TR06Agent(promptLoader);
    default: return null;
  }
}

/**
 * Get all theme research agent IDs
 */
export function getThemeResearchAgentIds(): string[] {
  return ['TR01', 'TR02', 'TR03', 'TR04', 'TR05', 'TR06'];
}

// ThemeResearchAgent already exported above
