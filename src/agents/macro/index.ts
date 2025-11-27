/**
 * Macro Research Agents
 * MR01-MR05: Macro-level research for MACRO pipeline
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Macro research payload
 */
export interface MacroResearchPayload {
  /** Macro topic being analyzed */
  topic: string;

  /** Research focus area */
  focusArea: string;

  /** Key indicators */
  indicators: Array<{
    name: string;
    currentValue: string;
    previousValue: string;
    trend: 'IMPROVING' | 'STABLE' | 'DETERIORATING';
    implication: string;
  }>;

  /** Regime assessment */
  regime: {
    current: 'EXPANSION' | 'PEAK' | 'CONTRACTION' | 'TROUGH';
    duration: string;
    nextPhase: string;
    probability: number;
  };

  /** Policy outlook */
  policy: {
    fedStance: 'HAWKISH' | 'NEUTRAL' | 'DOVISH';
    rateOutlook: 'HIKING' | 'PAUSE' | 'CUTTING';
    fiscalOutlook: 'EXPANSIONARY' | 'NEUTRAL' | 'CONTRACTIONARY';
  };

  /** Market implications */
  implications: Array<{
    assetClass: string;
    outlook: 'BULLISH' | 'NEUTRAL' | 'BEARISH';
    rationale: string;
  }>;

  /** Analysis content */
  analysis: string;

  /** Word count */
  wordCount: number;

  /** Citations */
  citations: Citation[];
}

/**
 * Base Macro Research Agent
 */
export abstract class MacroResearchAgent extends BaseAgent<MacroResearchPayload> {
  protected abstract readonly focusArea: string;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search for macro economic data',
        inputSchema: {
          type: 'object' as const,
          properties: { query: { type: 'string' } },
          required: ['query'],
        },
        run: async () => ({ results: [] }),
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): MacroResearchPayload {
    return {
      topic: context.symbol,
      focusArea: this.focusArea,
      indicators: this.extractIndicators(rawOutput),
      regime: this.extractRegime(rawOutput),
      policy: this.extractPolicy(rawOutput),
      implications: this.extractImplications(rawOutput),
      analysis: rawOutput,
      wordCount: rawOutput.split(/\s+/).length,
      citations: [],
    };
  }

  protected extractIndicators(text: string): MacroResearchPayload['indicators'] {
    const indicators: MacroResearchPayload['indicators'] = [];
    const matches = Array.from(text.matchAll(/(\w+(?:\s+\w+)?)[:\s]+(\d+(?:\.\d+)?%?)\s*(?:from|vs)\s*(\d+(?:\.\d+)?%?)/gi));
    for (const match of matches) {
      const current = parseFloat(match[2]);
      const previous = parseFloat(match[3]);
      indicators.push({
        name: match[1],
        currentValue: match[2],
        previousValue: match[3],
        trend: current > previous ? 'IMPROVING' : current < previous ? 'DETERIORATING' : 'STABLE',
        implication: '',
      });
    }
    return indicators;
  }

  protected extractRegime(text: string): MacroResearchPayload['regime'] {
    let current: MacroResearchPayload['regime']['current'] = 'EXPANSION';
    if (/contraction|recession/i.test(text)) current = 'CONTRACTION';
    else if (/peak|late.?cycle/i.test(text)) current = 'PEAK';
    else if (/trough|bottom/i.test(text)) current = 'TROUGH';

    return { current, duration: '12 months', nextPhase: '', probability: 0.6 };
  }

  protected extractPolicy(text: string): MacroResearchPayload['policy'] {
    return {
      fedStance: /hawkish/i.test(text) ? 'HAWKISH' : /dovish/i.test(text) ? 'DOVISH' : 'NEUTRAL',
      rateOutlook: /hik/i.test(text) ? 'HIKING' : /cut/i.test(text) ? 'CUTTING' : 'PAUSE',
      fiscalOutlook: /expansionary/i.test(text) ? 'EXPANSIONARY' : /contractionary/i.test(text) ? 'CONTRACTIONARY' : 'NEUTRAL',
    };
  }

  protected extractImplications(text: string): MacroResearchPayload['implications'] {
    const implications: MacroResearchPayload['implications'] = [];
    const assetClasses = ['equities', 'bonds', 'commodities', 'real estate', 'cash'];
    for (const asset of assetClasses) {
      const pattern = new RegExp(`${asset}[:\\s]+(bullish|bearish|neutral)`, 'gi');
      const match = text.match(pattern);
      if (match) {
        implications.push({
          assetClass: asset,
          outlook: /bullish/i.test(match[0]) ? 'BULLISH' : /bearish/i.test(match[0]) ? 'BEARISH' : 'NEUTRAL',
          rationale: '',
        });
      }
    }
    return implications;
  }

  protected extractFindings(payload: MacroResearchPayload, context: AgentContext): Finding[] {
    return [{
      findingId: `${this.config.id}-F1`,
      agentId: this.config.id,
      category: 'MACRO' as FindingCategory,
      significance: 'HIGH',
      title: `Macro regime: ${payload.regime.current}`,
      summary: `Current economic regime is ${payload.regime.current}, Fed stance is ${payload.policy.fedStance}`,
      detail: payload.analysis.slice(0, 500),
      citations: [],
      confidence: payload.regime.probability,
      timestamp: new Date().toISOString(),
      tags: ['macro', payload.regime.current.toLowerCase()],
    }];
  }

  protected extractClaims(payload: MacroResearchPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: MacroResearchPayload, context: AgentContext): Citation[] {
    return payload.citations;
  }
}

// MR01-MR05 Agent Classes
class MR01Agent extends MacroResearchAgent {
  protected readonly focusArea = 'indicators';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MR01', name: 'Economic Indicators', category: 'macro', version: '1.0.0', description: 'Tracks GDP, employment, inflation, and other key indicators', promptFile: 'macro/MR01-indicators.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search economic data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MR02Agent extends MacroResearchAgent {
  protected readonly focusArea = 'fed_policy';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MR02', name: 'Fed Policy', category: 'macro', version: '1.0.0', description: 'Analyzes Fed policy, rate expectations, and QT/QE', promptFile: 'macro/MR02-fed-policy.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search Fed data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MR03Agent extends MacroResearchAgent {
  protected readonly focusArea = 'regime';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MR03', name: 'Economic Regime', category: 'macro', version: '1.0.0', description: 'Determines current economic cycle phase and regime', promptFile: 'macro/MR03-regime.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search cycle data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MR04Agent extends MacroResearchAgent {
  protected readonly focusArea = 'global';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MR04', name: 'Global Macro', category: 'macro', version: '1.0.0', description: 'Analyzes global economic conditions and cross-border flows', promptFile: 'macro/MR04-global.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search global data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MR05Agent extends MacroResearchAgent {
  protected readonly focusArea = 'implications';
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MR05', name: 'Market Implications', category: 'macro', version: '1.0.0', description: 'Translates macro conditions into asset class implications', promptFile: 'macro/MR05-implications.md', requiredTools: [{ name: 'WebSearch', required: true, purpose: 'Search market data' }], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

/**
 * Create macro research agent by ID
 */
export function createMacroResearchAgent(agentId: string, promptLoader?: PromptLoader): MacroResearchAgent | null {
  switch (agentId) {
    case 'MR01': return new MR01Agent(promptLoader);
    case 'MR02': return new MR02Agent(promptLoader);
    case 'MR03': return new MR03Agent(promptLoader);
    case 'MR04': return new MR04Agent(promptLoader);
    case 'MR05': return new MR05Agent(promptLoader);
    default: return null;
  }
}

/**
 * Get all macro research agent IDs
 */
export function getMacroResearchAgentIds(): string[] {
  return ['MR01', 'MR02', 'MR03', 'MR04', 'MR05'];
}

// MacroResearchAgent already exported above
